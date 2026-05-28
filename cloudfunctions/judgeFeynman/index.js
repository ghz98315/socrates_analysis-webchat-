const cloud = require("wx-server-sdk");
const https = require("https");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const DEFAULT_CLOUDBASE_ENV = "cloud1-d5ga1grol18340e23";
const DEFAULT_CLOUDBASE_AI_PROVIDER = "hunyuan-v3";
const DEFAULT_CLOUDBASE_AI_MODEL = "hy3-preview";
const REQUEST_TIMEOUT_MS = 30000;
const CLOUDBASE_AI_TIMEOUT_MS = 20000;
const MAX_RETRIES = 2;
const db = cloud.database();
const command = db.command;
let cloudbaseApp = null;

async function checkContent(content) {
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
    throw error;
  }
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

function extractGeneratedText(response) {
  if (response && typeof response.text === "string" && response.text.trim()) {
    return response.text;
  }
  return extractContent(response);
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

function formatSubQuestionContext(subQuestions) {
  const items = Array.isArray(subQuestions) ? subQuestions : [];
  if (!items.length) {
    return "";
  }
  return items.map((item) => `（${item.label}）${item.content}`).join("\n");
}

function formatOptionContext(options) {
  const items = Array.isArray(options) ? options : [];
  if (!items.length) {
    return "";
  }
  return items.map((item) => `${item.label}. ${item.content}`).join("\n");
}

function buildJudgeMessages({ ocrContent, subQuestions = [], options = [], transcript }) {
  const subQuestionContext = formatSubQuestionContext(subQuestions);
  const optionContext = formatOptionContext(options);
  return [
    {
      role: "system",
      content:
        "你是数学错题费曼复述裁判。只判断学生是否真的理解解题入口，不要求完整算出答案。通过标准：1. 说出本题核心知识点或模型；2. 说清至少一个题干条件如何转化为式子、图形关系或限制；3. 说明第一步应该先做什么。计算小错、口误可宽容；核心模型错、条件漏读、只复述题干、只说“套公式”不通过。必须输出 JSON，不要 Markdown，字段为 is_passed 和 feedback。feedback 不超过 60 个中文字符，必须指出已通过点或最关键缺口。"
    },
    {
      role: "user",
      content: subQuestionContext
        ? `题干：${ocrContent}\n小问：\n${subQuestionContext}\n学生复述：${transcript}\n请按通过标准裁判。若学生只讲其中一小问，也要判断是否讲清该小问的入口，并给出一句具体反馈。`
        : optionContext
        ? `题干：${ocrContent}\n选项：\n${optionContext}\n学生复述：${transcript}\n请按通过标准裁判。选项是候选答案，不要当作题干条件，并给出一句具体反馈。`
        : `题干：${ocrContent}\n学生复述：${transcript}\n请按通过标准裁判，并给出一句具体反馈。`
    }
  ];
}

function getCloudbaseApp() {
  if (!cloudbaseApp) {
    const tcb = require("@cloudbase/node-sdk");
    cloudbaseApp = tcb.init({
      env: process.env.TCB_ENV || process.env.SCF_NAMESPACE || process.env.CLOUDBASE_ENV || DEFAULT_CLOUDBASE_ENV,
      timeout: Number(process.env.CLOUDBASE_AI_TIMEOUT_MS || CLOUDBASE_AI_TIMEOUT_MS)
    });
  }
  return cloudbaseApp;
}

async function requestCloudbaseAi({ messages }) {
  const ai = getCloudbaseApp().ai();
  const model = ai.createModel(process.env.CLOUDBASE_AI_PROVIDER || DEFAULT_CLOUDBASE_AI_PROVIDER);
  return model.generateText({
    model: process.env.CLOUDBASE_AI_MODEL || DEFAULT_CLOUDBASE_AI_MODEL,
    temperature: Number(process.env.AI_TEMPERATURE || 0.2),
    messages
  });
}

async function requestDeepSeek({ messages }) {
  return requestWithRetry({
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseUrl: process.env.DEEPSEEK_BASE_URL || DEFAULT_BASE_URL,
    payload: {
      model: process.env.DEEPSEEK_MODEL || DEFAULT_MODEL,
      temperature: Number(process.env.AI_TEMPERATURE || 0.2),
      response_format: { type: "json_object" },
      messages
    }
  });
}

function getFallbackJudgeResult(transcript) {
  const isPassed = String(transcript || "").trim().length >= 20;
  return {
    is_passed: isPassed,
    feedback: isPassed
      ? "通过：已经讲到核心条件和第一步入口。"
      : "还差一步：补充题干条件怎样变成式子或图形关系。"
  };
}

async function judgeWithModel({ ocrContent, subQuestions = [], options = [], transcript }) {
  const messages = buildJudgeMessages({ ocrContent, subQuestions, options, transcript });
  const provider = String(process.env.AI_PROVIDER || "cloudbase").toLowerCase();
  if (provider === "mock") {
    return getFallbackJudgeResult(transcript);
  }

  const canUseCloudbase = provider !== "deepseek";
  const canUseDeepSeek = Boolean(process.env.DEEPSEEK_API_KEY);

  if (canUseCloudbase) {
    try {
      const response = await requestCloudbaseAi({ messages });
      const result = normalizeJudgeResult(parseJsonContent(extractGeneratedText(response)));
      if (!validateJudgeResult(result)) {
        throw new Error("CloudBase AI judge response schema is invalid");
      }
      return result;
    } catch (error) {
      if (!canUseDeepSeek || process.env.AI_DISABLE_FALLBACK === "1") {
        throw error;
      }
      console.warn("CloudBase AI failed, falling back to DeepSeek", {
        message: error.message
      });
    }
  }

  if (!canUseDeepSeek) {
    return getFallbackJudgeResult(transcript);
  }

  const response = await requestDeepSeek({ messages });
  const result = normalizeJudgeResult(parseJsonContent(extractGeneratedText(response)));
  if (!validateJudgeResult(result)) {
    throw new Error("model judge response schema is invalid");
  }
  return result;
}

async function deductCredit(openid) {
  const users = db.collection(COLLECTIONS.USERS);
  const matched = await users
    .where({
      openid,
      credit_balance: command.gt(0)
    })
    .limit(1)
    .get();

  if (matched.data.length === 0) {
    const error = new Error("Insufficient credit");
    error.code = "INSUFFICIENT_CREDIT";
    throw error;
  }

  await users.doc(matched.data[0]._id).update({
    data: {
      credit_balance: command.inc(-1),
      updated_at: Date.now()
    }
  });
}

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const questionId = String(event.questionId || "").trim();
    const ocrContent = String(event.ocrContent || "").trim();
    const subQuestions = Array.isArray(event.subQuestions) ? event.subQuestions : [];
    const options = Array.isArray(event.options) ? event.options : [];
    const transcript = String(event.transcript || "").trim();

    if (!questionId || !ocrContent || !transcript) {
      return failure("VALIDATION_ERROR", "裁判信息不完整");
    }

    await checkContent(transcript);
    const result = await judgeWithModel({ questionId, ocrContent, subQuestions, options, transcript });
    await checkContent(result.feedback);
    if (process.env.AI_PROVIDER !== "mock") {
      await deductCredit(openid);
    }

    return success(result);
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }

    if (error.code === "INSUFFICIENT_CREDIT") {
      return failure("INSUFFICIENT_CREDIT", "免费 AI 次数已用完", error.message);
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
