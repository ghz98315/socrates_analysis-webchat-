function normalizeMathText(input) {
  let text = String(input || "");

  text = text
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\\[;；]/g, " ")
    .replace(/\\,/g, " ")
    .replace(/\\left\s*/g, "")
    .replace(/\\right\s*/g, "")
    .replace(/\{\\sqrt\s*\{\s*([^{}]+?)\s*\}\}/g, "√$1")
    .replace(/\\sqrt\s*\{\s*([^{}]+?)\s*\}/g, "√$1")
    .replace(/\{\s*\\sqrt\s*\{\s*([^{}]+?)\s*\}\s*\}/g, "√$1")
    .replace(/\\approx/g, "≈")
    .replace(/\\cos/g, "cos")
    .replace(/\^\s*\{\s*\\circ\s*\}/g, "°")
    .replace(/\^\s*\{\s*°\s*\}/g, "°")
    .replace(/\^\s*\\circ/g, "°")
    .replace(/\{\s*/g, "")
    .replace(/\s*\}/g, "")
    .replace(/\\/g, "")
    .replace(/\s*°/g, "°")
    .replace(/([0-9])\s+([0-9])\s*°/g, "$1$2°")
    .replace(/([0-9])\s*\.\s*([0-9])/g, "$1.$2")
    .replace(/√\s*([0-9])/g, "√$1")
    .replace(/\s*≈\s*/g, "≈")
    .replace(/\s+([，。；：、,.?？!！)）])/g, "$1")
    .replace(/([(（])\s+/g, "$1")
    .replace(/[ \t]+/g, " ")
    .trim();

  text = text
    .replace(/(\d+)\.\s*/g, "$1.")
    .replace(/\s*([A-D])\.\s*/g, " $1.")
    .replace(/\s*J\b/g, "J")
    .replace(/\(\s*\)/g, "（ ）")
    .replace(/\s*（\s*/g, "（")
    .replace(/\s*）\s*/g, "）");

  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(/(\d+\.\d+)\s+(\d)/g, "$1$2");
  }

  text = text
    .replace(/(\d+)[，,]\s*J/g, "$1J")
    .replace(/([：:，,\s])3\s*1\.732/g, "$1√3≈1.732")
    .replace(/([：:，,\s])2\s*1\.414/g, "$1√2≈1.414")
    .replace(/([（(]参考数据[：:]\s*)3\.?1\.732/g, "$1√3≈1.732")
    .replace(/([,，]\s*)2\.?1\.414/g, "$1√2≈1.414")
    .replace(/夹角为[，,]/g, "夹角为α，")
    .replace(/坡角为\s*([0-9]{2})[，,]/g, "坡角为$1°，")
    .replace(/坡角为\s*([0-9]{2})(?![0-9°])/g, "坡角为$1°")
    .replace(/([A-D]\.\d+)\s*\n\s*(\d+J)/g, "$1$2")
    .replace(/([0-9]{2})°?\s*(?=A\.)/g, "")
    .replace(/([。.)）])\s*(参考数据[：:])/g, "$1\n$2")
    .replace(/([（(]参考数据[：:][^)）]+[)）])\s*/g, "$1\n")
    .replace(/([。.)）])\s*(A\.)/g, "$1\n$2")
    .replace(/\s*(B\.)/g, "    $1")
    .replace(/\s*(C\.)/g, "    $1")
    .replace(/\s*(D\.)/g, "    $1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

module.exports = {
  normalizeMathText
};
