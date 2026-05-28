const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");
const { generateSocraticSteps, validateSteps } = require("./deepseek");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const command = db.command;

function cacheToSteps(cache) {
  if (!Array.isArray(cache) || cache.length < 3) {
    return null;
  }
  return {
    knowledge_point: cache[0],
    breakthrough: cache[1],
    pitfall: cache[2]
  };
}

function stepsToCache(steps) {
  return [steps.knowledge_point, steps.breakthrough, steps.pitfall];
}

async function checkDisplayText(steps) {
  const content = [steps.knowledge_point, steps.breakthrough, steps.pitfall].join("\n");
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

async function deductCredit(openid) {
  const users = db.collection(COLLECTIONS.USERS);
  const matched = await users
    .where({
      openid,
      credit_balance: command.gt(0)
    })
    .limit(1)
    .get();

  if (matched.data.length === 0) {
    const error = new Error("Insufficient credit");
    error.code = "INSUFFICIENT_CREDIT";
    throw error;
  }

  await users.doc(matched.data[0]._id).update({
    data: {
      credit_balance: command.inc(-1),
      updated_at: Date.now()
    }
  });
}

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const questionId = String(event.questionId || "").trim();
    const ocrContent = String(event.ocrContent || "").trim();
    const subQuestions = Array.isArray(event.subQuestions) ? event.subQuestions : [];
    const options = Array.isArray(event.options) ? event.options : [];

    if (!questionId || !ocrContent) {
      return failure("VALIDATION_ERROR", "缺少错题内容");
    }

    const questionResult = await db
      .collection(COLLECTIONS.QUESTIONS)
      .doc(questionId)
      .get()
      .catch(() => null);

    const question = questionResult && questionResult.data;
    if (question && question.openid !== openid) {
      return failure("NOT_FOUND", "错题不存在");
    }

    const cached = cacheToSteps(question && question.ai_steps_cache);
    if (cached) {
      return success(cached);
    }

    const steps = await generateSocraticSteps({
      ocrContent,
      subQuestions: subQuestions.length ? subQuestions : question && question.sub_questions,
      options: options.length ? options : question && question.options
    });
    if (!validateSteps(steps)) {
      return failure("SERVER_ERROR", "AI 输出格式不正确");
    }

    await checkDisplayText(steps);
    await deductCredit(openid);

    if (question) {
      await db.collection(COLLECTIONS.QUESTIONS).doc(questionId).update({
        data: {
          ai_steps_cache: stepsToCache(steps),
          updated_at: Date.now()
        }
      });
    }

    return success(steps);
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    if (error.code === "INSUFFICIENT_CREDIT") {
      return failure("INSUFFICIENT_CREDIT", "免费 AI 次数已用完", error.message);
    }

    if (error.errCode || /risk|security|content/i.test(error.message || "")) {
      return failure("CONTENT_REJECTED", "AI 提示暂时不能展示，请稍后重试", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
    }

    return failure("SERVER_ERROR", "AI 拆解失败，请稍后重试", error.message);
  }
};
