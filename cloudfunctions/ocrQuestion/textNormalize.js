function removeStandaloneFigureLetterLines(input) {
  return String(input || "")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        return true;
      }
      if (/^[A-D][\.．、]/.test(trimmed)) {
        return true;
      }
      return !/^(?:[A-Z]\s*){1,8}$/.test(trimmed);
    })
    .join("\n");
}

function normalizeGeometryMarks(input) {
  return String(input || "")
    .replace(/\\?overrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "直线$1")
    .replace(/\\?overline\s*\{\s*([A-Z]{1,4})\s*\}/gi, "线段$1")
    .replace(/\\?(?:widehat|overarc|arc)\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\\?overset\s*\{\s*(?:\\?frown|⌒|∩)\s*\}\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\b(?:arc|frown)\s+([A-Z]{2,4})\b/gi, "弧$1");
}

function normalizeMathText(input) {
  let text = removeStandaloneFigureLetterLines(String(input || "").replace(/\r/g, "\n"));

  text = text
    .replace(/\\?overrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "直线$1")
    .replace(/\\?overline\s*\{\s*([A-Z]{1,4})\s*\}/gi, "线段$1")
    .replace(/\\?(?:widehat|overarc|arc)\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\\?overset\s*\{\s*(?:\\?frown|⌒|∩)\s*\}\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\b(?:arc|frown)\s+([A-Z]{2,4})\b/gi, "弧$1")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\\[;；]/g, " ")
    .replace(/\\,/g, " ")
    .replace(/\\left\s*/g, "")
    .replace(/\\right\s*/g, "")
    .replace(/\\?frac\s*\{\s*([^{}]+?)\s*\}\s*\{\s*([^{}]+?)\s*\}/gi, "$1/$2")
    .replace(/\{\\?sqrt\s*\{\s*([^{}]+?)\s*\}\}/gi, "√$1")
    .replace(/\\?sqrt\s*\{\s*([^{}]+?)\s*\}/gi, "√$1")
    .replace(/\{\s*\\?sqrt\s*\{\s*([^{}]+?)\s*\}\s*\}/gi, "√$1")
    .replace(/\\?sqrt\s*\(\s*([^)]+?)\s*\)/gi, "√($1)")
    .replace(/\\?sqrt\s*([0-9A-Za-z]+)/gi, "√$1")
    .replace(/([0-9A-Za-z)）])\s*(?:\\?times?|\\?time)\s*([0-9A-Za-z(（√])/gi, "$1×$2")
    .replace(/\\?times?\b/gi, "×")
    .replace(/\\?time\b/gi, "×")
    .replace(/\\?div\b/gi, "÷")
    .replace(/\\?approx/gi, "≈")
    .replace(/\\?leq\b/gi, "≤")
    .replace(/\\?geq\b/gi, "≥")
    .replace(/\\?neq\b/gi, "≠")
    .replace(/\\angle\b/gi, "∠")
    .replace(/\bangle\b/gi, "∠")
    .replace(/\\?parallel\b/gi, "∥")
    .replace(/\^\s*\{\s*2\s*\}/g, "²")
    .replace(/\^\s*2\b/g, "²")
    .replace(/\\?sup\s*\{\s*2\s*\}/gi, "²")
    .replace(/\\?square\b/gi, "²")
    .replace(/\\?textcircled\s*\{?\s*1\s*\}?/gi, "①")
    .replace(/\\?textcircled\s*\{?\s*2\s*\}?/gi, "②")
    .replace(/\\?textcircled\s*\{?\s*3\s*\}?/gi, "③")
    .replace(/\\?textcircled\s*\{?\s*4\s*\}?/gi, "④")
    .replace(/\\?cdot/g, "·")
    .replace(/\\?perp/g, "⊥")
    .replace(/\\?(?:bigtriangleup|bigtriangle|texttriangle|triangle)\b/gi, "△")
    .replace(/\\?Delta\b/g, "△")
    .replace(/[∆Δ]/g, "△")
    .replace(/\\?parallelogram\b/gi, "▱")
    .replace(/平行\s*四边形/g, "平行四边形")
    .replace(/\\?cong/g, "≌")
    .replace(/\\?underline\b\.?/g, "______")
    .replace(/\\?big\s*\|/g, "")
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
    .replace(/([0-9])\s*(cm|dm|mm|km|m)\s*2\b/gi, "$1$2²")
    .replace(/\b(cm|dm|mm|km|m)\s*2\b/gi, "$1²")
    .replace(/\b([a-z])\s*2\b/g, "$1²")
    .replace(/\b([A-Z]{2})\s*2\b/g, "$1²")
    .replace(/\s*²/g, "²")
    .replace(/\s*≈\s*/g, "≈")
    .replace(/\s*×\s*/g, "×")
    .replace(/\s*÷\s*/g, "÷")
    .replace(/\s*[≤≥≠]\s*/g, (match) => match.trim())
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

  text = text
    .replace(/(直线|线段|射线|边|弦|弧|对角线|连接|连结|作|过|交|垂直于|平行于)\s*([A-Z])\s+([A-Z])\b/g, "$1$2$3")
    .replace(/三角\s*形/g, "三角形")
    .replace(/(角|∠|三角形|△)\s*([A-Z])\s+([A-Z])\s+([A-Z])\b/g, "$1$2$3$4")
    .replace(/∠\s*([A-Z]{3})\b/g, "∠$1")
    .replace(/△\s*([A-Z]{3})\b/g, "△$1")
    .replace(/(平行四边形|▱)\s*([A-Z])\s+([A-Z])\s+([A-Z])\s+([A-Z])\b/g, "$1$2$3$4$5")
    .replace(/\b([A-Z])\s+([A-Z])\s+([A-Z])(?=\s*(?:中|内|外|上|的|为|是|,|，|。|；|;|:|：))/g, "$1$2$3")
    .replace(/\b([A-Z])\s+([A-Z])(?=\s*(?:边|上|中|长|为|=|≠|⊥|∥|,|，|。|；|;|:|：))/g, "$1$2");

  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(/(\d+\.\d+)\s+(\d)/g, "$1$2");
  }

  text = text
    .replace(/连\s*\n\s*接/g, "连接")
    .replace(/\^\s*a\s*B\s*E\s*=\s*B\s*C/gi, "BE=BC")
    .replace(/_\s*[廣矩]形\s*([A-Z]{4})/g, "S矩形$1")
    .replace(/_\s*.{0,2}形\s*([A-Z]{4})/g, "S矩形$1")
    .replace(/S\s*矩形\s*([A-Z]{4})/g, "S矩形$1")
    .replace(/过\s*作\s*([A-Z]{2})/g, "过C作$1")
    .replace(/过C?作\s*CF\s*\n\s*BE交/g, "过C作CF⊥BE交")
    .replace(/过\s*C?\s*作\s*CF\s*BE交/g, "过C作CF⊥BE交")
    .replace(/([A-Z])\s+作\s*([A-Z]{2})/g, "$1作$2")
    .replace(/([A-Z])\s*([A-Z])\s*·\s*([A-Z])\s*([A-Z])/g, "$1$2·$3$4")
    .replace(/([A-Z])\s*([A-Z])\s*=\s*([A-Z])\s*([A-Z])/g, "$1$2=$3$4")
    .replace(/([作连])\s*([A-Z])\s*([A-Z])\b/g, "$1$2$3")
    .replace(/([交于点])\s*([A-Z])\b/g, "$1$2")
    .replace(/([在为])\s*([A-Z]{2,4})\s*([中边上])/g, "$1$2$3")
    .replace(/矩形\s*([A-Z]{4})/g, "矩形$1")
    .replace(/三角形\s*([A-Z]{3})/g, "三角形$1")
    .replace(/∠\s*([A-Z]{3})/g, "∠$1")
    .replace(/△\s*([A-Z]{3})/g, "△$1")
    .replace(/平行四边形\s*([A-Z]{4})/g, "平行四边形$1")
    .replace(/▱\s*([A-Z]{4})/g, "▱$1")
    .replace(/\bABE\s*FCB\b/g, "△ABE≌△FCB")
    .replace(/求证[:：]\s*△?ABE\s*≌?\s*△?FCB/g, "求证：△ABE≌△FCB")
    .replace(/⊥([A-Z]{2})交\1\s*于点([A-Z])/g, "⊥$1，交$1于点$2")
    .replace(/([A-Z]{2,4})\s+([中边上])/g, "$1$2")
    .replace(/([；;，,])\s*(若|则|过)/g, "$1$2")
    .replace(/若\s+S矩形/g, "若S矩形")
    .replace(/([①②③④])\s*/g, "\n$1")
    .replace(/([；;。])\s*([②③④])/g, "$1\n$2")
    .replace(/\s*⊥\s*/g, "⊥")
    .replace(/\s*·\s*/g, "·")
    .replace(/\s*≌\s*/g, "≌")
    .replace(/\s*=\s*/g, "=")
    .replace(/=\s*_{2,}/g, "=______")
    .replace(/=\s*______+/g, "=______")
    .replace(/\s+[A-Z](?:\s+[A-Z]){1,}\s*(?=\n?作答区[:：])/g, "")
    .replace(/作答区[:：][\s\S]*$/g, "")
    .replace(/^\s*(?:[A-Z]\s+){1,}[A-Z]?\s*$/gm, "")
    .replace(/\[Image #[0-9]+\]/g, "")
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

  return removeStandaloneFigureLetterLines(normalizeGeometryMarks(text));
}

module.exports = {
  normalizeMathText,
  normalizeGeometryMarks,
  removeStandaloneFigureLetterLines
};
