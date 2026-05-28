function normalizeLabel(label) {
  const value = String(label || "").trim();
  const circled = "\u2460\u2461\u2462\u2463\u2464\u2465\u2466\u2467\u2468";
  const circledIndex = circled.indexOf(value);
  if (circledIndex >= 0) {
    return String(circledIndex + 1);
  }
  const chineseMap = {
    "\u4e00": "1",
    "\u4e8c": "2",
    "\u4e09": "3",
    "\u56db": "4",
    "\u4e94": "5",
    "\u516d": "6",
    "\u4e03": "7",
    "\u516b": "8",
    "\u4e5d": "9"
  };
  return chineseMap[value] || value.replace(/[().\uFF08\uFF09]/g, "");
}

function normalizeSubQuestionContent(content) {
  return String(content || "").replace(/\s+/g, " ").trim();
}

function isAnswerableSubQuestion(content) {
  const text = String(content || "").replace(/\s+/g, "");
  if (!text) {
    return false;
  }

  const conditionLike =
    /^(?:\u82e5|\u5982\u679c|\u5f53|\u5df2\u77e5|\u8bbe|\u4ee4|\u7ed9\u51fa|\u5982\u56fe|\u5176\u4e2d|\u4e14|\u5e76\u4e14|\u8fde\u63a5|\u8fc7\u70b9|\u5728|\u70b9|\u7ebf\u6bb5|\u76f4\u7ebf|\u5706|\u77e9\u5f62|\u4e09\u89d2\u5f62|\u56db\u8fb9\u5f62)/.test(text);
  if (conditionLike) {
    return false;
  }

  const firstClause = text.split(/[\u3002\uff1b;,.，]/)[0] || text;
  if (/^(?:\u70b9|\u7ebf\u6bb5|\u76f4\u7ebf|\u5706|\u77e9\u5f62|\u4e09\u89d2\u5f62|\u56db\u8fb9\u5f62|[A-Z]{1,4}=|[A-Z]{1,4}\u22a5|[A-Z]{1,4}\u2225)/.test(firstClause)) {
    return false;
  }

  const answerIntent =
    /\u6c42|\u6c42\u8bc1|\u8bc1\u660e|\u8ba1\u7b97|\u89e3\u7b54|\u89e3|\u4f5c\u56fe|\u4f5c\u51fa|\u753b\u51fa|\u753b|\u5224\u65ad|\u8bf4\u660e|\u5199\u51fa|\u586b|\u586b\u5199|\u9009\u62e9|\u6bd4\u8f83|\u786e\u5b9a|\u8868\u793a|\u5316\u7b80|\u56e0\u5f0f\u5206\u89e3|\u89e3\u65b9\u7a0b|\u89e3\u4e0d\u7b49\u5f0f|\u5217\u5f0f|\u5217\u65b9\u7a0b|\u6c42\u51fa|\u6c42\u53d6\u503c|\u6c42\u8303\u56f4|\u6c42\u957f\u5ea6|\u6c42\u9762\u79ef|\u6c42\u5468\u957f|\u6c42\u4f53\u79ef|\u6c42\u5ea6\u6570|\u6c42\u5750\u6807|\u6c42\u89e3\u6790\u5f0f|\u6c42\u51fd\u6570|\u6c42\u6982\u7387|\u6c42\u6570\u91cf|\u6c42\u503c/.test(text);
  if (answerIntent) {
    return true;
  }

  return /[\uff1f?]$/.test(text);
}

function dedupeSubQuestions(items) {
  const seen = new Set();
  return items
    .map((item) => ({
      label: normalizeLabel(item.label),
      content: normalizeSubQuestionContent(item.content)
    }))
    .filter((item) => {
      if (!item.label || !item.content || seen.has(item.label) || !isAnswerableSubQuestion(item.content)) {
        return false;
      }
      seen.add(item.label);
      return true;
    })
    .slice(0, 8);
}

function detectMarkers(text) {
  const markerPattern = /(?:^|[\n\s\uff1b;\u3002\uff0c,\uff1a:])(?:[\uff08(]\s*([1-9\u4e00\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d])\s*[\uff09)]|([\u2460\u2461\u2462\u2463\u2464\u2465\u2466\u2467\u2468])|([1-9])\s*[.\uff0e\u3001])/g;
  const markers = [];
  let match = null;
  while ((match = markerPattern.exec(text))) {
    const raw = match[1] || match[2] || match[3] || "";
    const prefixLength = match[0].length - String(match[0]).trimStart().length;
    const markerStart = match.index + prefixLength;
    markers.push({
      label: normalizeLabel(raw),
      start: markerStart,
      contentStart: markerPattern.lastIndex
    });
  }
  return markers;
}

function detectSubQuestions(input) {
  const text = String(input || "").replace(/\r/g, "\n").trim();
  if (!text) {
    return [];
  }

  const markers = detectMarkers(text);
  if (markers.length < 2) {
    return [];
  }

  const items = markers.map((marker, index) => {
    const next = markers[index + 1];
    return {
      label: marker.label,
      content: text.slice(marker.contentStart, next ? next.start : text.length)
    };
  });

  return dedupeSubQuestions(items).filter((item) => item.content.length >= 2);
}

function formatQuestionWithSubQuestions(ocrContent, subQuestions) {
  const items = Array.isArray(subQuestions) ? subQuestions : [];
  if (!items.length) {
    return String(ocrContent || "").trim();
  }

  const text = String(ocrContent || "").replace(/\r/g, "\n").trim();
  const markers = detectMarkers(text);
  const answerableLabels = new Set(items.map((item) => String(item.label)));
  const firstAnswerableMarker = markers.find((marker) => answerableLabels.has(String(marker.label)));
  const stem = firstAnswerableMarker && firstAnswerableMarker.start > 0 ? text.slice(0, firstAnswerableMarker.start).trim() : "";
  const lines = stem ? [stem] : [];
  items.forEach((item) => {
    lines.push(`\uff08${item.label}\uff09${item.content}`);
  });
  return lines.join("\n");
}

module.exports = {
  detectSubQuestions,
  formatQuestionWithSubQuestions,
  isAnswerableSubQuestion
};
