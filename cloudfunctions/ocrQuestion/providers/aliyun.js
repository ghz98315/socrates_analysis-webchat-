const cloud = require("wx-server-sdk");
const fs = require("fs");
const path = require("path");
const OcrApi = require("@alicloud/ocr-api20210707");
const OpenApi = require("@alicloud/openapi-client");
const Util = require("@alicloud/tea-util");

const DEFAULT_ENDPOINT = "ocr-api.cn-hangzhou.aliyuncs.com";
const PROVIDER_VERSION = "aliyun-ocr-tmp-file-stream-v2";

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
  const config = new OpenApi.Config({
    accessKeyId: requireEnv("ALIYUN_ACCESS_KEY_ID"),
    accessKeySecret: requireEnv("ALIYUN_ACCESS_KEY_SECRET")
  });
  config.endpoint = process.env.ALIYUN_OCR_ENDPOINT || DEFAULT_ENDPOINT;
  return new OcrApi.default(config);
}

async function downloadImage(fileId) {
  const result = await cloud.downloadFile({ fileID: fileId });
  if (!result || !result.fileContent) {
    throw new Error("Failed to download image from cloud storage");
  }
  return result.fileContent;
}

function extractText(data) {
  if (!data) {
    return "";
  }

  const content = data.content || data.Content || data.text || data.Text;
  if (content) {
    return String(content);
  }

  if (Array.isArray(data.prism_wordsInfo)) {
    return data.prism_wordsInfo.map((item) => item.word || item.text || "").filter(Boolean).join("\n");
  }

  if (Array.isArray(data.wordsInfo)) {
    return data.wordsInfo.map((item) => item.word || item.text || "").filter(Boolean).join("\n");
  }

  return JSON.stringify(data);
}

async function recognizeEduQuestion({ client, body, runtime }) {
  if (typeof client.recognizeEduQuestionOcrWithOptions !== "function") {
    throw new Error("Aliyun SDK does not support recognizeEduQuestionOcrWithOptions");
  }
  const request = new OcrApi.RecognizeEduQuestionOcrRequest({
    body
  });
  return client.recognizeEduQuestionOcrWithOptions(request, runtime);
}

async function recognizeEduPaper({ client, body, runtime }) {
  const request = new OcrApi.RecognizeEduPaperOcrRequest({
    body
  });
  return client.recognizeEduPaperOcrWithOptions(request, runtime);
}

async function recognizeFormula({ client, body, runtime }) {
  const request = new OcrApi.RecognizeEduFormulaRequest({
    body
  });
  return client.recognizeEduFormulaWithOptions(request, runtime);
}

async function callAliyun({ client, apiName, body, runtime }) {
  if (apiName === "RecognizeEduPaperOcr") {
    return recognizeEduPaper({ client, body, runtime });
  }
  if (apiName === "RecognizeEduFormula") {
    return recognizeFormula({ client, body, runtime });
  }
  return recognizeEduQuestion({ client, body, runtime });
}

async function recognize({ fileId }) {
  const image = await downloadImage(fileId);
  const tempPath = path.join("/tmp", `ocr-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  fs.writeFileSync(tempPath, image);

  const client = createClient();
  const runtime = new Util.RuntimeOptions({});
  const apiName = process.env.ALIYUN_OCR_API || "RecognizeEduQuestionOcr";
  try {
    console.log("Aliyun OCR provider version:", PROVIDER_VERSION);
    const response = await callAliyun({
      client,
      apiName,
      body: fs.createReadStream(tempPath),
      runtime
    });

    const rawData = response && response.body && response.body.data;
    const data = typeof rawData === "string" ? JSON.parse(rawData) : rawData;
    const text = extractText(data).trim();

    if (!text) {
      throw new Error("Aliyun OCR returned empty text");
    }

    return {
      text,
      confidence: 0.8,
      provider: "aliyun",
      raw: data
    };
  } finally {
    try {
      fs.unlinkSync(tempPath);
    } catch (error) {
      // Temporary file cleanup failure should not hide OCR results.
    }
  }
}

module.exports = {
  recognize
};
