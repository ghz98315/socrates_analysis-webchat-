const cloud = require("wx-server-sdk");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const ALLOWED_SCENES = new Set(["manual_input", "asr_transcript", "ai_display"]);

exports.main = async (event) => {
  try {
    requireOpenId(cloud);

    const content = String(event.content || "").trim();
    const scene = String(event.scene || "");

    if (!ALLOWED_SCENES.has(scene)) {
      return failure("VALIDATION_ERROR", "安全检查场景不合法");
    }

    if (!content) {
      return success(null);
    }

    await cloud.openapi.security.msgSecCheck({
      content
    });

    return success(null);
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    return failure("CONTENT_REJECTED", "这段内容暂时不能展示，请调整后再试", {
      errCode: error.errCode,
      errMsg: error.errMsg || error.message
    });
  }
};
