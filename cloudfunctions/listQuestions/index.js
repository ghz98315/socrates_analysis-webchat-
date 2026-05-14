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
    const keyword = String(event.keyword || "").trim();
    const status = event.status || "all";
    const questionType = event.question_type || "all";
    const tag = String(event.tag || "").trim();

    const where = {
      openid,
      status: command.neq(0)
    };

    if (status !== "all") {
      where.status = Number(status);
    }

    if (questionType !== "all") {
      where.question_type = Number(questionType);
    }

    if (tag) {
      where.tags = tag;
    }

    let query = db.collection(COLLECTIONS.QUESTIONS).where(where).orderBy("created_at", "desc").limit(100);
    const result = await query.get();
    let questions = result.data;

    if (keyword) {
      questions = questions.filter((question) => String(question.ocr_content || "").includes(keyword));
    }

    return success({
      questions
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    return failure("SERVER_ERROR", "题库查询失败，请稍后重试", error.message);
  }
};
