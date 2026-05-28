const cloud = require("wx-server-sdk");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");
const { detectSubQuestions, formatQuestionWithSubQuestions } = require("./subQuestions");
const { detectQuestionOptions, formatQuestionWithOptions } = require("./questionOptions");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

function isValidQuestionType(value) {
  return [1, 2, 3].includes(Number(value));
}

function isValidStatus(value) {
  return [0, 1].includes(Number(value));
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
    const imageUrl = String(event.image_url || "").trim();
    const figureImageUrl = String(event.figure_image_url || "").trim();
    const ocrContent = String(event.ocr_content || "").trim();
    const requestedSubQuestions = Array.isArray(event.sub_questions) ? event.sub_questions : [];
    const subQuestions = requestedSubQuestions.length ? requestedSubQuestions : detectSubQuestions(ocrContent);
    const requestedOptions = Array.isArray(event.options) ? event.options : [];
    const questionType = Number(event.question_type);
    const options = requestedOptions.length ? requestedOptions : Number(questionType) === 1 ? detectQuestionOptions(ocrContent) : [];
    const optionFormattedContent = Number(questionType) === 1 ? formatQuestionWithOptions(ocrContent, options) : ocrContent;
    const formattedOcrContent = formatQuestionWithSubQuestions(optionFormattedContent, subQuestions);
    const subject = String(event.subject || "math");
    const status = Number(event.status);

    if (!imageUrl || !ocrContent || !isValidQuestionType(questionType) || !isValidStatus(status)) {
      return failure("VALIDATION_ERROR", "错题信息不完整");
    }

    if (subject !== "math") {
      return failure("VALIDATION_ERROR", "MVP 阶段仅支持数学");
    }

    await checkContent(formattedOcrContent);

    const now = Date.now();
    const question = {
      openid,
      image_url: imageUrl,
      figure_image_url: figureImageUrl,
      ocr_content: formattedOcrContent,
      sub_questions: subQuestions,
      options,
      question_type: questionType,
      subject: "math",
      status,
      tags: [],
      anti_mistake_action: "",
      ai_steps_cache: [],
      created_at: now
    };

    const created = await db.collection(COLLECTIONS.QUESTIONS).add({
      data: question
    });

    console.log("question saved", {
      questionId: created._id,
      hasImage: Boolean(imageUrl),
      hasFigureImage: Boolean(figureImageUrl),
      figureImageUrl
    });

    return success({
      question: {
        _id: created._id,
        ...question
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

    return failure("SERVER_ERROR", "错题保存失败，请稍后重试", error.message);
  }
};
