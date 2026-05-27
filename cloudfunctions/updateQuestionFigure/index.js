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
    const questionId = String(event.questionId || event.question_id || "").trim();
    const figureImageUrl = String(event.figure_image_url || "").trim();

    if (!questionId || !figureImageUrl) {
      return failure("VALIDATION_ERROR", "图形信息不完整");
    }

    const updatedAt = Date.now();
    const result = await db
      .collection(COLLECTIONS.QUESTIONS)
      .where({
        _id: questionId,
        openid,
        status: command.neq(0)
      })
      .update({
        data: {
          figure_image_url: figureImageUrl,
          updated_at: updatedAt
        }
      });

    if (!result.stats || result.stats.updated === 0) {
      return failure("NOT_FOUND", "未找到可更新的错题");
    }

    console.log("question figure updated", {
      questionId,
      hasFigureImage: Boolean(figureImageUrl),
      figureImageUrl
    });

    return success({
      questionId,
      figure_image_url: figureImageUrl,
      updated_at: updatedAt
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }
    return failure("SERVER_ERROR", "图形保存失败，请稍后重试", error.message);
  }
};
