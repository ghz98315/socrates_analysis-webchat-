const https = require("https");

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const DEFAULT_CLOUDBASE_ENV = "cloud1-d5ga1grol18340e23";
const DEFAULT_CLOUDBASE_AI_PROVIDER = "hunyuan-v3";
const DEFAULT_CLOUDBASE_AI_MODEL = "hy3-preview";
const REQUEST_TIMEOUT_MS = 30000;
const CLOUDBASE_AI_TIMEOUT_MS = 20000;
const MAX_RETRIES = 2;

let cloudbaseApp = null;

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
    throw new Error("model response is missing message content");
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

function normalizeSteps(value) {
  return {
    knowledge_point: String(value.knowledge_point || "").trim(),
    breakthrough: String(value.breakthrough || "").trim(),
    pitfall: String(value.pitfall || "").trim()
  };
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

function buildSocraticMessages(ocrContent, subQuestions = [], options = []) {
  const subQuestionContext = formatSubQuestionContext(subQuestions);
  const optionContext = formatOptionContext(options);
  const userContent = subQuestionContext
    ? `\u8bf7\u57fa\u4e8e\u4e0b\u9762\u9898\u5e72\u751f\u6210\u4e09\u6bb5\u9762\u5411\u5b66\u751f\u7684\u63d0\u793a\u3002\u8fd9\u662f\u4e00\u9053\u591a\u5c0f\u95ee\u5927\u9898\uff0c\u8bf7\u4f18\u5148\u56f4\u7ed5\u5c0f\u95ee\u7684\u5171\u540c\u89e3\u9898\u5165\u53e3\uff0c\u5e76\u5728 breakthrough \u4e2d\u6307\u51fa\u5e94\u5148\u5904\u7406\u54ea\u4e00\u5c0f\u95ee\u6216\u54ea\u4e2a\u5171\u7528\u6761\u4ef6\u3002knowledge_point \u548c pitfall \u5404 24 \u5230 70 \u4e2a\u4e2d\u6587\u5b57\u7b26\uff1bbreakthrough \u5728 50 \u5230 110 \u4e2a\u4e2d\u6587\u5b57\u7b26\u3002\n\u9898\u5e72\uff1a${ocrContent}\n\u5c0f\u95ee\uff1a\n${subQuestionContext}`
    : optionContext
    ? `\u8bf7\u57fa\u4e8e\u4e0b\u9762\u9009\u62e9\u9898\u751f\u6210\u4e09\u6bb5\u9762\u5411\u5b66\u751f\u7684\u63d0\u793a\u3002\u9009\u9879 A/B/C/D \u662f\u5019\u9009\u7b54\u6848\uff0c\u4e0d\u8981\u628a\u5b83\u4eec\u5f53\u4f5c\u9898\u5e72\u6761\u4ef6\u3002knowledge_point \u548c pitfall \u5404 24 \u5230 70 \u4e2a\u4e2d\u6587\u5b57\u7b26\uff1bbreakthrough \u5728 50 \u5230 110 \u4e2a\u4e2d\u6587\u5b57\u7b26\u3002\n\u9898\u5e72\uff1a${ocrContent}\n\u9009\u9879\uff1a\n${optionContext}`
    : `\u8bf7\u57fa\u4e8e\u4e0b\u9762\u9898\u5e72\u751f\u6210\u4e09\u6bb5\u9762\u5411\u5b66\u751f\u7684\u63d0\u793a\u3002knowledge_point \u548c pitfall \u5404 24 \u5230 70 \u4e2a\u4e2d\u6587\u5b57\u7b26\uff1bbreakthrough \u5728 50 \u5230 110 \u4e2a\u4e2d\u6587\u5b57\u7b26\uff0c\u8981\u6bd4\u4e00\u53e5\u53e3\u53f7\u66f4\u5177\u4f53\uff0c\u4f46\u53ea\u80fd\u8bb2\u7b2c\u4e00\u6b65\u548c\u5207\u5165\u7406\u7531\u3002\u4e09\u6bb5\u90fd\u5fc5\u987b\u8d34\u5408\u9898\u5e72\u7684\u5177\u4f53\u4fe1\u606f\uff0c\u8bed\u6c14\u76f4\u63a5\u3001\u514b\u5236\u3001\u53ef\u6267\u884c\u3002\n\u9898\u5e72\uff1a${ocrContent}`;
  return [
    {
      role: "system",
      content:
        "\u4f60\u662f\u9762\u5411\u4e2d\u5c0f\u5b66\u751f\u6570\u5b66\u9519\u9898\u590d\u76d8\u7684\u82cf\u683c\u62c9\u5e95\u5f0f\u8001\u5e08\u3002\u76ee\u6807\u662f\u5e2e\u52a9\u5b66\u751f\u53d1\u73b0\u81ea\u5df1\u5361\u5728\u54ea\u91cc\uff0c\u800c\u4e0d\u662f\u66ff\u5b66\u751f\u89e3\u9898\u3002\u53ea\u8f93\u51fa JSON\uff0c\u4e0d\u8981 Markdown\u3002\u5b57\u6bb5\u5fc5\u987b\u4e3a knowledge_point\u3001breakthrough\u3001pitfall\u3002knowledge_point \u6307\u51fa\u672c\u9898\u6700\u53ef\u80fd\u8003\u67e5\u7684\u6838\u5fc3\u6982\u5ff5\u6216\u6a21\u578b\uff1bbreakthrough \u7ed9\u51fa\u7a0d\u5fae\u5c55\u5f00\u7684\u7b2c\u4e00\u6b65\u5207\u5165\u52a8\u4f5c\uff0c\u5fc5\u987b\u8bf4\u660e\u4e3a\u4ec0\u4e48\u5148\u505a\u8fd9\u4e00\u6b65\uff0c\u5e76\u70b9\u540d\u9898\u5e72\u4e2d\u7684\u4e00\u4e2a\u5177\u4f53\u6761\u4ef6\u6216\u76ee\u6807\uff1bpitfall \u7ed9\u51fa\u4e00\u4e2a\u4e0b\u6b21\u53ef\u6267\u884c\u7684\u9632\u9519\u68c0\u67e5\u3002\u7981\u6b62\u7ed9\u6700\u7ec8\u7b54\u6848\u3001\u5b8c\u6574\u63a8\u5bfc\u3001\u8fde\u7eed\u8ba1\u7b97\u6b65\u9aa4\uff0c\u4e5f\u4e0d\u8981\u4f7f\u7528\u201c\u7b54\u6848\u662f\u201d\u201c\u7ed3\u679c\u4e3a\u201d\u7b49\u8868\u8ff0\u3002"
    },
    {
      role: "user",
      content: userContent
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

function getFallbackSteps() {
  return {
    knowledge_point: "\u5148\u5224\u65ad\u8fd9\u9898\u8003\u67e5\u7684\u6838\u5fc3\u5173\u7cfb\uff1a\u6570\u91cf\u5173\u7cfb\u3001\u56fe\u5f62\u6027\u8d28\u8fd8\u662f\u51fd\u6570\u6a21\u578b\u3002",
    breakthrough: "\u7b2c\u4e00\u6b65\u5148\u628a\u9898\u5e72\u6761\u4ef6\u9010\u6761\u7ffb\u8bd1\u6210\u5f0f\u5b50\u3001\u56fe\u5f62\u6807\u6ce8\u6216\u5df2\u77e5\u6e05\u5355\uff0c\u518d\u627e\u80fd\u76f4\u63a5\u8fde\u63a5\u76ee\u6807\u7684\u90a3\u6761\u5173\u7cfb\u3002",
    pitfall: "\u52a8\u7b14\u524d\u5148\u68c0\u67e5\u9690\u85cf\u9650\u5236\uff0c\u5982\u5b9a\u4e49\u57df\u3001\u5355\u4f4d\u3001\u89d2\u5ea6\u3001\u7aef\u70b9\u6216\u8fd1\u4f3c\u6761\u4ef6\u3002"
  };
}

async function generateSocraticSteps({ ocrContent, subQuestions = [], options = [] }) {
  const messages = buildSocraticMessages(ocrContent, subQuestions, options);
  const provider = String(process.env.AI_PROVIDER || "cloudbase").toLowerCase();
  if (provider === "mock") {
    return getFallbackSteps();
  }

  const canUseCloudbase = provider !== "deepseek";
  const canUseDeepSeek = Boolean(process.env.DEEPSEEK_API_KEY);

  if (canUseCloudbase) {
    try {
      const response = await requestCloudbaseAi({ messages });
      const steps = normalizeSteps(parseJsonContent(extractGeneratedText(response)));
      if (!validateSteps(steps)) {
        throw new Error("CloudBase AI response schema is invalid");
      }
      return steps;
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
    return getFallbackSteps();
  }

  const response = await requestDeepSeek({ messages });
  const steps = normalizeSteps(parseJsonContent(extractGeneratedText(response)));
  if (!validateSteps(steps)) {
    throw new Error("model response schema is invalid");
  }
  return steps;
}

function validateSteps(steps) {
  return Boolean(
    steps &&
      typeof steps.knowledge_point === "string" &&
      typeof steps.breakthrough === "string" &&
      typeof steps.pitfall === "string"
  );
}

module.exports = {
  generateSocraticSteps,
  validateSteps,
  parseJsonContent,
  buildSocraticMessages
};
