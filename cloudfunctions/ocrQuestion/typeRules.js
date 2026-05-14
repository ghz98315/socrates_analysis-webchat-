function inferQuestionType(text) {
  const normalized = String(text || "").replace(/\s+/g, "");

  if (/[A-D][\.．、]/.test(normalized) || /选择题|下列|选项|正确的是|错误的是/.test(normalized)) {
    return 1;
  }

  if (/填空|____|＿|横线|空格|求值[:：]?$/.test(normalized)) {
    return 2;
  }

  return 3;
}

function needsLlmReview(confidence, text) {
  const normalized = String(text || "").trim();
  if (!normalized) {
    return true;
  }
  return Number(confidence || 0) < 0.8 || normalized.length < 12;
}

module.exports = {
  inferQuestionType,
  needsLlmReview
};
