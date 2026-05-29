const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const status = String(event.status || "all");
    const questionId = String(event.questionId || "").trim();

    const where = {
      openid
    };

    if (status !== "all") {
      where.status = status;
    }

    if (questionId) {
      where.question_id = questionId;
    }

    const result = await db
      .collection(COLLECTIONS.REVIEW_LOGS)
      .where(where)
      .orderBy("scheduled_date", "asc")
      .limit(500)
      .get();

    return success({
      logs: result.data || []
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    return failure("SERVER_ERROR", "复习日志查询失败，请稍后重试", error.message);
  }
};
