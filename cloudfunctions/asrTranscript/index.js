const cloud = require("wx-server-sdk");
const tencentcloud = require("tencentcloud-sdk-nodejs");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const AsrClient = tencentcloud.asr.v20190614.Client;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    const error = new Error(`${name} is not configured`);
    error.code = "CONFIG_ERROR";
    throw error;
  }
  return value;
}

function createClient() {
  const region = normalizeRegion(process.env.TENCENT_ASR_REGION || "ap-guangzhou");
  return new AsrClient({
    credential: {
      secretId: requireEnv("TENCENT_SECRET_ID"),
      secretKey: requireEnv("TENCENT_SECRET_KEY")
    },
    region,
    profile: {
      httpProfile: {
        endpoint: "asr.tencentcloudapi.com",
        reqTimeout: 30
      }
    }
  });
}

function normalizeRegion(region) {
  return String(region || "ap-guangzhou").trim().replace(/_/g, "-");
}

async function checkContent(content) {
  if (!String(content || "").trim()) {
    return;
  }

  try {
    await cloud.openapi.security.msgSecCheck({ content });
  } catch (error) {
    if (error.errCode === -604101) {
      console.warn("msgSecCheck system error ignored in MVP debug", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
      return;
    }
    error.code = "CONTENT_REJECTED";
    throw error;
  }
}

function normalizeFormat(format) {
  const value = String(format || "mp3").toLowerCase();
  if (["wav", "pcm", "ogg-opus", "speex", "silk", "mp3", "m4a", "aac", "amr"].includes(value)) {
    return value;
  }
  return "mp3";
}

function getTencentErrorCode(error) {
  return error.code || error.name || error.Code || "";
}

function getTencentRequestId(error) {
  return error.requestId || error.RequestId || "";
}

function isTencentAuthError(error) {
  return /^AuthFailure/i.test(getTencentErrorCode(error)) || /credentials|signature/i.test(error.message || "");
}

exports.main = async (event) => {
  try {
    requireOpenId(cloud);
    const fileId = String(event.fileId || "").trim();
    const voiceFormat = normalizeFormat(event.voiceFormat);

    if (!fileId) {
      return failure("VALIDATION_ERROR", "缺少录音文件");
    }

    console.log("asrTranscript request", {
      fileId,
      voiceFormat,
      clientFileSize: event.fileSize || 0,
      clientDuration: event.duration || 0,
      region: normalizeRegion(process.env.TENCENT_ASR_REGION || "ap-guangzhou"),
      engine: process.env.TENCENT_ASR_ENGINE_MODEL_TYPE || "16k_zh"
    });

    const audio = await cloud.downloadFile({ fileID: fileId });
    const buffer = audio && audio.fileContent;
    if (!buffer || buffer.length === 0) {
      return failure("VALIDATION_ERROR", "录音文件为空");
    }

    if (buffer.length > MAX_AUDIO_BYTES) {
      return failure("VALIDATION_ERROR", "录音太长，请控制在 60 秒内");
    }

    console.log("asrTranscript audio downloaded", {
      bytes: buffer.length,
      voiceFormat
    });

    const client = createClient();
    const response = await client.SentenceRecognition({
      ProjectId: 0,
      SubServiceType: 2,
      EngSerViceType: process.env.TENCENT_ASR_ENGINE_MODEL_TYPE || "16k_zh",
      SourceType: 1,
      VoiceFormat: voiceFormat,
      UsrAudioKey: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      Data: buffer.toString("base64"),
      DataLen: buffer.length,
      FilterDirty: 0,
      FilterModal: 0,
      FilterPunc: 0,
      ConvertNumMode: 1,
      WordInfo: 0
    });

    console.log("asrTranscript tencent response", {
      requestId: response.RequestId,
      audioDuration: response.AudioDuration || 0,
      resultLength: String(response.Result || "").length
    });

    const transcript = String(response.Result || "").trim();
    if (!transcript) {
      return failure("ASR_EMPTY", "没有识别到有效语音");
    }

    await checkContent(transcript);

    return success({
      transcript,
      provider: "tencent",
      audioDuration: response.AudioDuration || 0
    });
  } catch (error) {
    console.error("asrTranscript error", {
      code: getTencentErrorCode(error),
      name: error.name,
      message: error.message,
      requestId: getTencentRequestId(error),
      errCode: error.errCode,
      errMsg: error.errMsg
    });

    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    if (error.code === "CONFIG_ERROR") {
      return failure("CONFIG_ERROR", "ASR 环境变量未配置", error.message);
    }

    if (isTencentAuthError(error)) {
      return failure("CONFIG_ERROR", "腾讯云 ASR 密钥校验失败，请检查 SecretId、SecretKey 和授权状态", {
        code: getTencentErrorCode(error),
        name: error.name,
        message: error.message,
        requestId: getTencentRequestId(error)
      });
    }

    if (error.code === "CONTENT_REJECTED" || /risk|security|content/i.test(error.message || "")) {
      return failure("CONTENT_REJECTED", "转写内容暂时不能展示，请重新录制或手动输入", {
        errCode: error.errCode,
        errMsg: error.errMsg || error.message
      });
    }

    return failure("SERVER_ERROR", "语音转写失败，请稍后重试", {
      code: getTencentErrorCode(error),
      name: error.name,
      message: error.message,
      requestId: getTencentRequestId(error),
      errCode: error.errCode,
      errMsg: error.errMsg
    });
  }
};
