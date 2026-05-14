const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const reviewSteps = [1, 3, 7, 15];

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const questionId = String(event.questionId || "").trim();

    if (!questionId) {
      return failure("VALIDATION_ERROR", "缺少错题 ID");
    }

    const questionResult = await db.collection(COLLECTIONS.QUESTIONS).doc(questionId).get().catch(() => null);
    const question = questionResult && questionResult.data;

    if (!question || question.openid !== openid) {
      return failure("NOT_FOUND", "错题不存在");
    }

    if (question.status !== 1) {
      return failure("VALIDATION_ERROR", "只有真实错题需要生成复习计划");
    }

    const logsCollection = db.collection(COLLECTIONS.REVIEW_LOGS);
    const existing = await logsCollection
      .where({
        openid,
        question_id: questionId
      })
      .get();

    if (existing.data.length > 0) {
      return success({
        logs: existing.data
      });
    }

    const now = new Date();
    const createdAt = Date.now();
    const logs = reviewSteps.map((step) => ({
      openid,
      question_id: questionId,
      scheduled_date: formatDate(addDays(now, step)),
      ebbinghaus_step: step,
      status: "pending",
      feynman_transcript: "",
      created_at: createdAt
    }));

    const createdLogs = [];
    for (const log of logs) {
      const created = await logsCollection.add({ data: log });
      createdLogs.push({
        _id: created._id,
        ...log
      });
    }

    return success({
      logs: createdLogs
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    return failure("SERVER_ERROR", "复习计划生成失败，请稍后重试", error.message);
  }
};
