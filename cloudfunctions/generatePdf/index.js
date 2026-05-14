const cloud = require("wx-server-sdk");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { COLLECTIONS } = require("./shared/config");
const { requireOpenId } = require("./shared/auth");
const { success, failure } = require("./shared/response");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const command = db.command;

function escapePdfText(text) {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, "?");
}

function buildPdfBuffer({ title, lines }) {
  const contentLines = [`BT /F1 18 Tf 50 790 Td (${escapePdfText(title)}) Tj`];
  lines.slice(0, 30).forEach((line) => {
    contentLines.push(`0 -22 Td /F1 10 Tf (${escapePdfText(line).slice(0, 95)}) Tj`);
  });
  contentLines.push("ET");
  const stream = contentLines.join("\n");
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${object}\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf);
}

function buildLines(questions, kind) {
  const lines = [];
  let currentType = 0;
  questions.forEach((question, index) => {
    if (question.question_type !== currentType) {
      currentType = question.question_type;
      const title = currentType === 1 ? "Multiple Choice" : currentType === 2 ? "Fill in the Blank" : "Solution";
      lines.push(title);
    }
    lines.push(`${index + 1}. ${question.ocr_content}`);
    if (kind === "answer") {
      lines.push(`Tags: ${(question.tags || []).join(", ") || "-"}`);
      lines.push(`Patch: ${question.anti_mistake_action || "-"}`);
      if (Array.isArray(question.ai_steps_cache) && question.ai_steps_cache.length) {
        lines.push(`Hints: ${question.ai_steps_cache.join(" | ")}`);
      }
    } else {
      lines.push("Answer: ______________________________");
    }
  });
  return lines;
}

exports.main = async (event) => {
  try {
    const openid = requireOpenId(cloud);
    const questionIds = Array.isArray(event.questionIds) ? event.questionIds.map(String).filter(Boolean) : [];
    const kind = event.kind === "answer" ? "answer" : "blank";

    if (questionIds.length === 0) {
      return failure("VALIDATION_ERROR", "组卷篮为空");
    }

    const result = await db
      .collection(COLLECTIONS.QUESTIONS)
      .where({
        _id: command.in(questionIds),
        openid,
        status: command.neq(0)
      })
      .get();

    const questions = result.data.sort((a, b) => a.question_type - b.question_type);
    const title = kind === "answer" ? "Bug-Free Study Answer Paper" : "Bug-Free Study Blank Paper";
    const buffer = buildPdfBuffer({
      title,
      lines: buildLines(questions, kind)
    });
    const tempPath = path.join(os.tmpdir(), `${kind}-${Date.now()}.pdf`);
    fs.writeFileSync(tempPath, buffer);
    const cloudPath = `prints/${openid}/${kind}-${Date.now()}.pdf`;
    const upload = await cloud.uploadFile({
      cloudPath,
      fileContent: fs.createReadStream(tempPath)
    });

    return success({
      fileId: upload.fileID,
      kind
    });
  } catch (error) {
    if (error.code === "UNAUTHORIZED") {
      return failure("UNAUTHORIZED", "请先完成登录", error.message);
    }
    return failure("SERVER_ERROR", "PDF 生成失败，请稍后重试", error.message);
  }
};
