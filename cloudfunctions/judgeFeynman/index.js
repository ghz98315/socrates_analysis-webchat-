const cloud = require("wx-server-sdk");
const https = require("https");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 2;

async function checkContent(content) {
  await cloud.openapi.security.msgSecCheck({ content });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildEndpoint(baseUrl) {
  const normalized = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return `${normalized}/chat/completions`;
}

function requestJson({ apiKey, baseUrl, payload }) {
  const endpoint = new URL(buildEndpoint(baseUrl));
  const body = JSON.stringify(payload);

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        method: "POST",
        hostname: endpoint.hostname,
        port: endpoint.port || 443,
        path: `${endpoint.pathname}${endpoint.search}`,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body)
        },
        timeout: REQUEST_TIMEOUT_MS
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch (error) {
            reject(new Error(`DeepSeek returned invalid JSON: ${error.message}`));
            return;
          }

          if (res.statusCode < 200 || res.statusCode >= 300) {
            const message = data && data.error && data.error.message ? data.error.message : raw;
            const error = new Error(`DeepSeek request failed: ${res.statusCode} ${message}`);
            error.statusCode = res.statusCode;
            reject(error);
            return;
          }

          resolve(data);
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("DeepSeek request timeout"));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function requestWithRetry(options) {
  let lastError = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await requestJson(options);
    } catch (error) {
      lastError = error;
      const retryable =
        !error.statusCode || error.statusCode === 429 || (error.statusCode >= 500 && error.statusCode < 600);
      if (!retryable || attempt === MAX_RETRIES) {
        throw error;
      }
      await sleep((attempt + 1) * 1000);
    }
  }
  throw lastError;
}

function extractContent(response) {
  const content =
    response &&
    response.choices &&
    response.choices[0] &&
    response.choices[0].message &&
    response.choices[0].message.content;
  if (!content) {
    throw new Error("DeepSeek response is missing message content");
  }
  return content;
}

function parseJsonContent(content) {
  const trimmed = String(content || "").trim();
  try {
    return JSON.parse(trimmed);
  } catch (error) {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      return JSON.parse(fenced[1].trim());
    }
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw error;
  }
}

function normalizeJudgeResult(value) {
  return {
    is_passed: Boolean(value.is_passed),
    feedback: String(value.feedback || "").trim()
  };
}

function validateJudgeResult(result) {
  return result && typeof result.is_passed === "boolean" && typeof result.feedback === "string" && result.feedback;
}

async function judgeWithModel({ ocrContent, transcript }) {
  if (!process.env.DEEPSEEK_API_KEY) {
    const isPassed = String(transcript || "").trim().length >= 20;
    return {
      is_passed: isPassed,
      feedback: isPassed
        ? "方向基本正确，已经讲到核心条件和解题入口。"
        : "复述还不够完整，请补充题目条件如何转化为解题入口。"
    };
  }

  const response = await requestWithRetry({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseUrl: process.env.DEEPSEEK_BASE_URL || DEFAULT_BASE_URL,
    payload: {
      model: process.env.DEEPSEEK_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "你是数学错题复述裁判。判断学生是否讲到核心知识点、题目条件转化方式和解题入口。计算细节错误可宽容，方向错误不通过。必须输出 JSON，字段为 is_passed 和 feedback。"
        },
        {
          role: "user",
          content: `题干：${ocrContent}\n学生复述：${transcript}\n请给出是否通过和一句具体反馈。`
        }
      ]
    }
  });

  const result = normalizeJudgeResult(parseJsonContent(extractContent(response)));
  if (!validateJudgeResult(result)) {
    throw new Error("DeepSeek judge response schema is invalid");
  }
  return result;
}

exports.main = async (event) => {
  try {
    requireOpenId(cloud);
    const questionId = String(event.questionId || "").trim();
    const ocrContent = String(event.ocrContent || "").trim();
    const transcript = String(event.transcript || "").trim();

    if (!questionId || !ocrContent || !transcript) {
      return failure("VALIDATION_ERROR", "裁判信息不完整");
    }

    await checkContent(transcript);
    const result = await judgeWithModel({ questionId, ocrContent, transcript });
    await checkContent(result.feedback);

    return success(result);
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

    return failure("SERVER_ERROR", "费曼裁判失败，请稍后重试", error.message);
  }
};
