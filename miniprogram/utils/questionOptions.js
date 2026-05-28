function normalizeOptionLabel(label) {
  return String(label || "").trim().toUpperCase();
}

function normalizeOptionContent(content) {
  return String(content || "").replace(/\s+/g, " ").trim();
}

function detectQuestionOptions(input) {
  const text = String(input || "").replace(/\r/g, "\n").trim();
  if (!text) {
    return [];
  }

  const markerPattern = /(?:^|[\n\s\uff1b;\u3002\uff0c,\uff1a:])([A-Da-d])\s*[.．、\uff0e]/g;
  const markers = [];
  let match = null;
  while ((match = markerPattern.exec(text))) {
    const prefixLength = match[0].length - String(match[0]).trimStart().length;
    markers.push({
      label: normalizeOptionLabel(match[1]),
      start: match.index + prefixLength,
      contentStart: markerPattern.lastIndex
    });
  }

  if (markers.length < 2) {
    return [];
  }

  const options = markers.map((marker, index) => {
    const next = markers[index + 1];
    return {
      label: marker.label,
      content: normalizeOptionContent(text.slice(marker.contentStart, next ? next.start : text.length))
    };
  });

  const expectedOrder = ["A", "B", "C", "D"];
  const seen = new Set();
  const filtered = options.filter((item, index) => {
    if (!item.content || seen.has(item.label)) {
      return false;
    }
    seen.add(item.label);
    return item.label === expectedOrder[index];
  });

  return filtered.length >= 2 ? filtered.slice(0, 4) : [];
}

function formatQuestionWithOptions(ocrContent, options) {
  const items = Array.isArray(options) ? options : [];
  if (!items.length) {
    return String(ocrContent || "").trim();
  }

  const text = String(ocrContent || "").replace(/\r/g, "\n").trim();
  const firstLabel = items[0].label;
  const firstPattern = new RegExp(`(?:^|[\\n\\s\\uff1b;\\u3002\\uff0c,\\uff1a:])${firstLabel}\\s*[.．、\\uff0e]`, "i");
  const firstMatch = text.match(firstPattern);
  const stem = firstMatch && firstMatch.index > 0 ? text.slice(0, firstMatch.index).trim() : "";
  const lines = stem ? [stem] : [];
  items.forEach((item) => {
    lines.push(`${item.label}. ${item.content}`);
  });
  return lines.join("\n");
}

module.exports = {
  detectQuestionOptions,
  formatQuestionWithOptions
};
