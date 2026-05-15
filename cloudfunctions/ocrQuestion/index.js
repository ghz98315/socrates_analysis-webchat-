const cloud = require("wx-server-sdk");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");
const tencentProvider = require("./providers/tencent");
const aliyunProvider = require("./providers/aliyun");
const { inferQuestionType, needsLlmReview } = require("./typeRules");
const { normalizeMathText } = require("./textNormalize");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const FUNCTION_VERSION = "ocrQuestion-entry-v3";

function selectProvider() {
  const provider = process.env.OCR_PROVIDER || "aliyun";
  if (provider === "tencent") {
    return tencentProvider;
  }
  if (provider === "aliyun") {
    return aliyunProvider;
  }
  const error = new Error(`Unsupported OCR provider: ${provider}`);
  error.code = "OCR_PROVIDER_INVALID";
  throw error;
}

exports.main = async (event) => {
  console.log("ocrQuestion function version:", FUNCTION_VERSION);
  try {
    requireOpenId(cloud);

    const fileId = String(event.fileId || "").trim();
    const subject = String(event.subject || "math");

    if (!fileId) {
      return failure("VALIDATION_ERROR", "缺少错题图片");
    }

    if (subject !== "math") {
      return failure("VALIDATION_ERROR", "MVP 阶段仅支持数学");
    }

    const provider = selectProvider();
    const result = await provider.recognize({ fileId, subject });
    const rawText = String(result.text || "").trim();
    const text = normalizeMathText(rawText);
    const confidence = Number(result.confidence || 0);
    const questionType = inferQuestionType(text);

    return success({
      ocr_content: text,
      raw_ocr_content: rawText,
      question_type: questionType,
      subject: "math",
      confidence,
      provider: result.provider || process.env.OCR_PROVIDER || "aliyun",
      needs_llm_review: needsLlmReview(confidence, text)
    });
  } catch (error) {
    console.error("ocrQuestion error", {
      message: error.message,
      code: error.code,
      stack: error.stack
    });
    const code = error.code || "SERVER_ERROR";
    const message = code === "UNAUTHORIZED" ? "请先完成登录" : "题目识别失败，请稍后重试";
    return failure(code, message, {
      version: FUNCTION_VERSION,
      detail: error.message
    });
  }
};
