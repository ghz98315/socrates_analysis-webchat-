const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

function normalizeTags(tags) {
  if (!Array.isArray(tags)) {
    return [];
  }
  return Array.from(
    new Set(
      tags
        .map((tag) => String(tag || "").trim())
        .filter(Boolean)
        .map((tag) => tag.slice(0, 8))
    )
  ).slice(0, 8);
}

async function checkContent(tags, action) {
  const content = [...tags, action].join("\n").trim();
  if (!content) {
    return;
  }
  try {
    await cloud.openapi.security.msgSecCheck({
      content
    });
  } catch (error) {
    if (error.errCode === -604101) {
      console.warn("msgSecCheck system error ignored in MVP debug", {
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
    const questionId = String(event.questionId || "").trim();
    const tags = normalizeTags(event.tags);
    const action = String(event.anti_mistake_action || "").trim().slice(0, 60);

    if (!questionId || tags.length === 0 || !action) {
      return failure("VALIDATION_ERROR", "诊断信息不完整");
    }

    const questions = db.collection(COLLECTIONS.QUESTIONS);
    const questionResult = await questions.doc(questionId).get().catch(() => null);
    const question = questionResult && questionResult.data;

    if (!question || question.openid !== openid) {
      return failure("NOT_FOUND", "错题不存在");
    }

    await checkContent(tags, action);

    await questions.doc(questionId).update({
      data: {
        tags,
        anti_mistake_action: action,
        updated_at: Date.now()
      }
    });

    return success({
      question: {
        ...question,
        tags,
        anti_mistake_action: action,
        updated_at: Date.now()
      }
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    if (error.errCode || /risk|security|content/i.test(error.message || "")) {
      return failure("CONTENT_REJECTED", "这段内容暂时不能展示，请调整后再试", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
    }

    return failure("SERVER_ERROR", "诊断保存失败，请稍后重试", error.message);
  }
};
