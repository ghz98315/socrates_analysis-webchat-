const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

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
    const reviewLogId = String(event.reviewLogId || "").trim();
    const questionId = String(event.questionId || "").trim();
    const isPassed = Boolean(event.is_passed);
    const transcript = String(event.feynman_transcript || "").trim();

    if (!reviewLogId || !questionId || !transcript) {
      return failure("VALIDATION_ERROR", "复习结果不完整");
    }

    const logs = db.collection(COLLECTIONS.REVIEW_LOGS);
    const questions = db.collection(COLLECTIONS.QUESTIONS);
    const logResult = await logs.doc(reviewLogId).get().catch(() => null);
    const log = logResult && logResult.data;

    if (!log || log.openid !== openid || log.question_id !== questionId) {
      return failure("NOT_FOUND", "复习记录不存在");
    }

    const status = isPassed ? "passed" : "failed";
    await logs.doc(reviewLogId).update({
      data: {
        status,
        feynman_transcript: transcript,
        updated_at: Date.now()
      }
    });

    const updatedLog = {
      ...log,
      status,
      feynman_transcript: transcript,
      updated_at: Date.now()
    };

    if (isPassed) {
      const result = { log: updatedLog };
      if (log.ebbinghaus_step === 15) {
        await questions.doc(questionId).update({
          data: {
            status: 2,
            updated_at: Date.now()
          }
        });
        result.question_status = 2;
      }
      return success(result);
    }

    const retryLog = {
      openid,
      question_id: questionId,
      scheduled_date: formatDate(addDays(new Date(), 1)),
      ebbinghaus_step: 1,
      status: "pending",
      feynman_transcript: "",
      created_at: Date.now()
    };
    const created = await logs.add({ data: retryLog });

    return success({
      log: updatedLog,
      nextLog: {
        _id: created._id,
        ...retryLog
      }
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    return failure("SERVER_ERROR", "复习结果保存失败，请稍后重试", error.message);
  }
};
