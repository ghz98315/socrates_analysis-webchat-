const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const command = db.command;

const feedbackTypes = ["recognition", "crop", "ai_hint", "pdf", "experience", "other"];
const FEEDBACK_REWARD_AMOUNT = 20;
const usefulKeywords = [
  "识别", "ocr", "裁剪", "拍照", "图片", "图形", "题干", "公式", "手写",
  "ai", "提示", "答案", "思路", "错因", "分析", "题库", "搜索", "筛选",
  "复习", "艾宾浩斯", "费曼", "复述", "组卷", "试卷", "pdf", "打印",
  "额度", "奖励", "次数", "登录", "同步", "跨设备", "首页", "设置",
  "tab", "按钮", "页面", "弹窗", "返回", "卡住", "报错", "加载", "慢",
  "不准", "错误", "失败", "不能", "无法", "不好用", "看不懂", "建议",
  "希望", "增加", "改进", "优化", "调整", "太小", "太大", "遮挡", "重叠"
];
const lowValuePhrases = [
  "很好", "不错", "挺好", "好用", "可以", "没了", "没有", "没意见",
  "无", "暂无", "测试", "test", "666", "哈哈", "随便", "领额度",
  "送额度", "给额度", "拿奖励"
];

function normalizeText(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

function getMeaningfulText(content) {
  return String(content || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^\u4e00-\u9fa5a-z0-9]/g, "");
}

function evaluateFeedback(content) {
  const compact = getMeaningfulText(content);
  const matchedKeywords = usefulKeywords.filter((keyword) => compact.includes(keyword.toLowerCase()));
  const chineseCount = (compact.match(/[\u4e00-\u9fa5]/g) || []).length;
  const letterCount = (compact.match(/[a-z]/g) || []).length;
  const uniqueChars = new Set(compact.split("")).size;

  if (compact.length < 5 || chineseCount + letterCount < 4) {
    return {
      ok: false,
      reason: "too_short",
      message: "请写清楚具体问题或建议，例如哪个功能不好用、哪里不准、希望怎么改。"
    };
  }

  if (/^(.)\1{4,}$/.test(compact) || uniqueChars <= 2) {
    return {
      ok: false,
      reason: "repeated_text",
      message: "这条反馈内容重复较多，请补充具体问题或改进建议。"
    };
  }

  const isLowValue = lowValuePhrases.some((phrase) => compact.includes(phrase.toLowerCase()));
  if (isLowValue && compact.length <= 10 && matchedKeywords.length === 0) {
    return {
      ok: false,
      reason: "too_generic",
      message: "这条反馈还不够具体，请说明遇到的问题、影响或希望改成什么样。"
    };
  }

  if (matchedKeywords.length === 0 && compact.length < 12) {
    return {
      ok: false,
      reason: "no_product_signal",
      message: "请围绕错题录入、AI 提示、题库、复习、组卷或页面体验写一条具体建议。"
    };
  }

  return {
    ok: true,
    reason: "useful",
    matchedKeywords
  };
}

async function checkContent(content) {
  if (!content.trim()) {
    return;
  }
  try {
    await cloud.openapi.security.msgSecCheck({
      content
    });
  } catch (error) {
    if (error.errCode === -604101) {
      console.warn("msgSecCheck system error ignored in feedback", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
      return;
    }
    throw error;
  }
}

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const type = feedbackTypes.includes(event.type) ? event.type : "other";
    const content = normalizeText(event.content, 1000);
    const contact = normalizeText(event.contact, 120);
    const source = normalizeText(event.source || "settings", 80);
    const context = event.context && typeof event.context === "object" ? event.context : {};

    if (content.length < 5) {
      return failure("VALIDATION_ERROR", "请至少写 5 个字，方便我们判断问题");
    }

    const evaluation = evaluateFeedback(content);
    if (!evaluation.ok) {
      return failure("INVALID_FEEDBACK", evaluation.message, {
        reason: evaluation.reason
      });
    }

    await checkContent(`${content}\n${contact}`);

    const now = Date.now();
    const created = await db.collection(COLLECTIONS.FEEDBACKS).add({
      data: {
        openid,
        type,
        content,
        contact,
        source,
        context,
        status: "new",
        quality: {
          reason: evaluation.reason,
          matched_keywords: evaluation.matchedKeywords
        },
        reward_granted: false,
        created_at: now
      }
    });

    let rewardGranted = false;
    let newCreditBalance = null;
    const feedbacks = db.collection(COLLECTIONS.FEEDBACKS);
    const users = db.collection(COLLECTIONS.USERS);
    const userResult = await users.where({ openid }).limit(1).get();
    const user = userResult.data[0];

    if (user && !user.feedback_reward_granted_at) {
      const currentBalance = Number(user.credit_balance || 0);
      newCreditBalance = currentBalance + FEEDBACK_REWARD_AMOUNT;
      await users.doc(user._id).update({
        data: {
          credit_balance: command.inc(FEEDBACK_REWARD_AMOUNT),
          feedback_reward_granted_at: now
        }
      });
      await feedbacks.doc(created._id).update({
        data: {
          reward_granted: true,
          reward_amount: FEEDBACK_REWARD_AMOUNT
        }
      });
      rewardGranted = true;
    }

    return success({
      feedbackId: created._id,
      created_at: now,
      rewardGranted,
      rewardAmount: rewardGranted ? FEEDBACK_REWARD_AMOUNT : 0,
      newCreditBalance
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    if (error.errCode || /risk|security|content/i.test(error.message || "")) {
      return failure("CONTENT_REJECTED", "这段反馈暂时无法提交，请调整后再试", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
    }

    return failure("SERVER_ERROR", "反馈提交失败，请稍后重试", error.message);
  }
};
