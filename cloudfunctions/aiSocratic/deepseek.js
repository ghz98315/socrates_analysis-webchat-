const https = require("https");

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 2;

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

function normalizeSteps(value) {
  return {
    knowledge_point: String(value.knowledge_point || "").trim(),
    breakthrough: String(value.breakthrough || "").trim(),
    pitfall: String(value.pitfall || "").trim()
  };
}

async function generateSocraticSteps({ ocrContent }) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return {
      knowledge_point: "先判断这题对应的数学模型，不进入计算。",
      breakthrough: "把题干里的条件翻译成方程、不等式或图像关系，再找限制条件。",
      pitfall: "不要急着算结果，先检查定义域、端点、单位和隐藏条件。"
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
            "你是面向中小学生数学错题复盘的苏格拉底式老师。只给启发，不给最终答案，不写完整计算过程。必须输出 JSON，字段为 knowledge_point、breakthrough、pitfall。"
        },
        {
          role: "user",
          content: `请基于下面题干生成三段提示，每段不超过 80 个中文字符。\n题干：${ocrContent}`
        }
      ]
    }
  });

  const steps = normalizeSteps(parseJsonContent(extractContent(response)));
  if (!validateSteps(steps)) {
    throw new Error("DeepSeek response schema is invalid");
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
  validateSteps
};
