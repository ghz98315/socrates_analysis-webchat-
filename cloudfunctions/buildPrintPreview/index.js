const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const command = db.command;

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const questionIds = Array.isArray(event.questionIds) ? event.questionIds.map(String).filter(Boolean) : [];

    if (questionIds.length === 0) {
      return success({ questions: [] });
    }

    const result = await db
      .collection(COLLECTIONS.QUESTIONS)
      .where({
        _id: command.in(questionIds),
        openid,
        status: command.neq(0)
      })
      .get();

    const order = new Map(questionIds.map((id, index) => [id, index]));
    const questions = result.data.sort((a, b) => {
      if (a.question_type !== b.question_type) {
        return a.question_type - b.question_type;
      }
      return (order.get(a._id) || 0) - (order.get(b._id) || 0);
    });

    return success({ questions });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }
    return failure("SERVER_ERROR", "组卷预览生成失败，请稍后重试", error.message);
  }
};
