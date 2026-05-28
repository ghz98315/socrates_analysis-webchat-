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
const zlib = require("zlib");

function toUtf16BeHex(text) {
  const normalized = String(text || "").replace(/[\u0000-\u001f\u007f]/g, " ");
  const codePoints = Array.from(normalized);
  const buffer = Buffer.alloc(codePoints.length * 2);
  codePoints.forEach((char, index) => {
    const code = char.codePointAt(0);
    buffer.writeUInt16BE(code > 0xffff ? 0x003f : code, index * 2);
  });
  return buffer.toString("hex").toUpperCase();
}

function wrapText(text, maxChars) {
  const chars = Array.from(String(text || "").replace(/\s+/g, " ").trim());
  if (chars.length === 0) {
    return [""];
  }

  const lines = [];
  for (let index = 0; index < chars.length; index += maxChars) {
    lines.push(chars.slice(index, index + maxChars).join(""));
  }
  return lines;
}

function chunkLines(lines, maxLinesPerPage) {
  const chunks = [];
  for (let index = 0; index < lines.length; index += maxLinesPerPage) {
    chunks.push(lines.slice(index, index + maxLinesPerPage));
  }
  return chunks.length ? chunks : [[]];
}

function getJpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      break;
    }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        width: buffer.readUInt16BE(offset + 7),
        height: buffer.readUInt16BE(offset + 5)
      };
    }
    offset += 2 + length;
  }
  return null;
}

function getPngInfo(buffer) {
  if (buffer.length < 33 || buffer[0] !== 0x89 || buffer.toString("ascii", 1, 4) !== "PNG") {
    return null;
  }

  let offset = 8;
  const info = {
    width: 0,
    height: 0,
    colorType: 0,
    bitDepth: 0,
    idat: []
  };

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > buffer.length) {
      return null;
    }

    if (type === "IHDR") {
      info.width = buffer.readUInt32BE(dataStart);
      info.height = buffer.readUInt32BE(dataStart + 4);
      info.bitDepth = buffer[dataStart + 8];
      info.colorType = buffer[dataStart + 9];
    } else if (type === "IDAT") {
      info.idat.push(buffer.slice(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  if (!info.width || !info.height || info.bitDepth !== 8 || ![0, 2, 4, 6].includes(info.colorType) || info.idat.length === 0) {
    return null;
  }

  return info;
}

function unfilterPngScanlines(raw, width, height, bytesPerPixel) {
  const stride = width * bytesPerPixel;
  const output = Buffer.alloc(stride * height);
  let inputOffset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = raw[inputOffset];
    inputOffset += 1;
    const rowStart = y * stride;

    for (let x = 0; x < stride; x += 1) {
      const rawByte = raw[inputOffset + x];
      const left = x >= bytesPerPixel ? output[rowStart + x - bytesPerPixel] : 0;
      const up = y > 0 ? output[rowStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bytesPerPixel ? output[rowStart - stride + x - bytesPerPixel] : 0;
      let value = rawByte;

      if (filter === 1) {
        value = rawByte + left;
      } else if (filter === 2) {
        value = rawByte + up;
      } else if (filter === 3) {
        value = rawByte + Math.floor((left + up) / 2);
      } else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = rawByte + predictor;
      }

      output[rowStart + x] = value & 0xff;
    }

    inputOffset += stride;
  }

  return output;
}

function pngToRgbImage(buffer) {
  const info = getPngInfo(buffer);
  if (!info) {
    return null;
  }

  const bytesPerPixel = info.colorType === 6 ? 4 : info.colorType === 4 ? 2 : info.colorType === 2 ? 3 : 1;
  const inflated = zlib.inflateSync(Buffer.concat(info.idat));
  const pixels = unfilterPngScanlines(inflated, info.width, info.height, bytesPerPixel);

  if (info.colorType === 6) {
    const rgb = Buffer.alloc(info.width * info.height * 3);
    for (let source = 0, target = 0; source < pixels.length; source += 4, target += 3) {
      rgb[target] = pixels[source];
      rgb[target + 1] = pixels[source + 1];
      rgb[target + 2] = pixels[source + 2];
    }
    return {
      buffer: zlib.deflateSync(rgb),
      filter: "/FlateDecode",
      colorSpace: "/DeviceRGB",
      width: info.width,
      height: info.height
    };
  }

  if (info.colorType === 2) {
    return {
      buffer: zlib.deflateSync(pixels),
      filter: "/FlateDecode",
      colorSpace: "/DeviceRGB",
      width: info.width,
      height: info.height
    };
  }

  if (info.colorType === 4) {
    const gray = Buffer.alloc(info.width * info.height);
    for (let source = 0, target = 0; source < pixels.length; source += 2, target += 1) {
      gray[target] = pixels[source];
    }
    return {
      buffer: zlib.deflateSync(gray),
      filter: "/FlateDecode",
      colorSpace: "/DeviceGray",
      width: info.width,
      height: info.height
    };
  }

  return {
    buffer: zlib.deflateSync(pixels),
    filter: "/FlateDecode",
    colorSpace: "/DeviceGray",
    width: info.width,
    height: info.height
  };
}

function buildImageXObject(image, objectNumber) {
  const hex = `${image.buffer.toString("hex").toUpperCase()}>`;
  return `${objectNumber} 0 obj << /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace ${image.colorSpace} /BitsPerComponent 8 /Filter [/ASCIIHexDecode ${image.filter}] /Length ${hex.length} >> stream\n${hex}\nendstream endobj`;
}

function normalizeMathDisplayText(input) {
  return removeStandaloneFigureLetterLines(String(input || ""))
    .replace(/\\?overrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "射线$1")
    .replace(/\\?overleftrightarrow\s*\{\s*([A-Z]{1,4})\s*\}/gi, "直线$1")
    .replace(/\\?overline\s*\{\s*([A-Z]{1,4})\s*\}/gi, "线段$1")
    .replace(/\\?(?:widehat|overarc|arc)\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\\?overset\s*\{\s*(?:\\?frown|⌒|∩)\s*\}\s*\{\s*([A-Z]{1,4})\s*\}/gi, "弧$1")
    .replace(/\b(?:arc|frown)\s+([A-Z]{2,4})\b/gi, "弧$1")
    .replace(/\\?(?:bigtriangleup|bigtriangle|texttriangle|triangle)\b/gi, "△")
    .replace(/\\?Delta\b/g, "△")
    .replace(/[∆Δ]/g, "△")
    .replace(/\\angle\b/gi, "∠")
    .replace(/\bangle\b/gi, "∠")
    .replace(/\^\s*\{\s*2\s*\}/g, "²")
    .replace(/\^\s*2\b/g, "²")
    .replace(/\\?sup\s*\{\s*2\s*\}/gi, "²")
    .replace(/\\?square\b/gi, "²")
    .replace(/([0-9])\s*(cm|dm|mm|km|m)\s*2\b/gi, "$1$2²")
    .replace(/\b(cm|dm|mm|km|m)\s*2\b/gi, "$1²")
    .replace(/\b([a-z])\s*2\b/g, "$1²")
    .replace(/\b([A-Z]{2})\s*2\b/g, "$1²")
    .replace(/\s*²/g, "²")
    .replace(/(直线|线段|射线|边|弦|弧|对角线|连接|连结|作|过|交|垂直于|平行于)\s*([A-Z])\s+([A-Z])\b/g, "$1$2$3")
    .replace(/三角\s*形/g, "三角形")
    .replace(/(角|∠|三角形|△)\s*([A-Z])\s+([A-Z])\s+([A-Z])\b/g, "$1$2$3$4")
    .replace(/三角形\s*([A-Z]{3})/g, "三角形$1")
    .replace(/∠\s*([A-Z]{3})/g, "∠$1")
    .replace(/△\s*([A-Z]{3})/g, "△$1")
    .replace(/\\?parallelogram\b/gi, "▱")
    .replace(/平行\s*四边形/g, "平行四边形")
    .replace(/(平行四边形|▱)\s*([A-Z])\s+([A-Z])\s+([A-Z])\s+([A-Z])\b/g, "$1$2$3$4$5")
    .replace(/平行四边形\s*([A-Z]{4})/g, "平行四边形$1")
    .replace(/▱\s*([A-Z]{4})/g, "▱$1")
    .replace(/\b([A-Z])\s+([A-Z])\s+([A-Z])(?=\s*(?:中|内|外|上|的|为|是|,|，|。|；|;|:|：))/g, "$1$2$3")
    .replace(/\b([A-Z])\s+([A-Z])(?=\s*(?:边|上|中|长|为|=|≠|⊥|∥|,|，|。|；|;|:|：))/g, "$1$2");
}

function removeStandaloneFigureLetterLines(input) {
  return String(input || "")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^[A-D][\.．、]/.test(trimmed)) {
        return true;
      }
      return !/^(?:[A-Z]\s*){1,8}$/.test(trimmed);
    })
    .join("\n");
}

function buildImagePlacement({ image, maxWidth, maxHeight }) {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  return {
    width,
    height
  };
}

function createTextOp(text, x, y, fontSize = 10) {
  return `BT /F1 ${fontSize} Tf 1 0 0 1 ${x} ${y} Tm <${toUtf16BeHex(text)}> Tj ET`;
}

function getQuestionFigureFileId(question) {
  return String(question.figure_image_url || question.figureImageUrl || question.figure_file_id || "").trim();
}

function getQuestionFigureMode(question) {
  return getQuestionFigureFileId(question) ? "figure-image" : "no-figure-image";
}

async function loadQuestionImages(questions) {
  const images = [];
  for (const question of questions) {
    const fileId = getQuestionFigureFileId(question);
    if (!fileId) {
      images.push({
        image: null,
        error: "NO_IMAGE_URL"
      });
      continue;
    }

    try {
      const result = await cloud.downloadFile({ fileID: fileId });
      const fileContent = result && result.fileContent;
      const buffer = Buffer.isBuffer(fileContent) ? fileContent : fileContent ? Buffer.from(fileContent) : null;
      if (!buffer || buffer.length < 16) {
        images.push({
          image: null,
          error: "EMPTY_IMAGE_FILE"
        });
        continue;
      }

      let image = null;
      if (buffer[0] === 0xff && buffer[1] === 0xd8) {
        const size = getJpegSize(buffer);
        if (size) {
          image = {
            buffer,
            filter: "/DCTDecode",
            colorSpace: "/DeviceRGB",
            width: size.width,
            height: size.height
          };
        }
      } else {
        image = pngToRgbImage(buffer);
      }

      console.log("PDF question image probe", {
        questionId: question._id,
        fileId,
        source: getQuestionFigureMode(question),
        bytes: buffer.length,
        embedded: Boolean(image),
        width: image && image.width,
        height: image && image.height
      });

      images.push({
        image,
        error: image ? "" : "UNSUPPORTED_IMAGE_FORMAT"
      });
    } catch (error) {
      console.warn("question image skipped in PDF", {
        questionId: question._id,
        fileId,
        source: getQuestionFigureMode(question),
        message: error.message
      });
      images.push({
        image: null,
        error: error.message || "IMAGE_DOWNLOAD_FAILED"
      });
    }
  }
  return images;
}

function buildPdfBuffer({ title, pages }) {
  const fontObjectNumber = 3 + pages.length * 2;
  const cidFontObjectNumber = fontObjectNumber + 1;
  let nextObjectNumber = cidFontObjectNumber + 1;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    ""
  ];
  const pageRefs = [];
  const imageObjects = [];

  pages.forEach((page, pageIndex) => {
    const pageObjectNumber = 3 + pageIndex * 2;
    const contentObjectNumber = pageObjectNumber + 1;
    pageRefs.push(`${pageObjectNumber} 0 R`);
    const xObjectEntries = [];

    const contentLines = [
      createTextOp(pageIndex === 0 ? title : `${title} (${pageIndex + 1})`, 50, 790, 18)
    ];

    page.blocks.forEach((block) => {
      let y = block.y;
      block.lines.forEach((line) => {
        contentLines.push(createTextOp(line, 50, y, 10));
        y -= 14;
      });

      if (block.image) {
        const imageObjectNumber = nextObjectNumber;
        nextObjectNumber += 1;
        const imageName = `Im${pageIndex + 1}_${xObjectEntries.length + 1}`;
        const placement = block.imagePlacement || buildImagePlacement({
          image: block.image,
          maxWidth: block.imageMaxWidth || 500,
          maxHeight: block.imageMaxHeight || 180
        });
        const imageY = block.imageY;
        xObjectEntries.push(`/${imageName} ${imageObjectNumber} 0 R`);
        contentLines.push(`q ${placement.width} 0 0 ${placement.height} ${block.imageX || 50} ${imageY} cm /${imageName} Do Q`);
        imageObjects.push(buildImageXObject(block.image, imageObjectNumber));
      }
    });

    const stream = contentLines.join("\n");
    const xObjects = xObjectEntries.length ? `/XObject << ${xObjectEntries.join(" ")} >>` : "";
    objects.push(
      `${pageObjectNumber} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontObjectNumber} 0 R >> ${xObjects} >> /Contents ${contentObjectNumber} 0 R >> endobj`,
      `${contentObjectNumber} 0 obj << /Length ${Buffer.byteLength(stream, "latin1")} >> stream\n${stream}\nendstream endobj`
    );
  });

  objects[1] = `2 0 obj << /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pageRefs.length} >> endobj`;
  objects.push(
    `${fontObjectNumber} 0 obj << /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [${cidFontObjectNumber} 0 R] >> endobj`,
    `${cidFontObjectNumber} 0 obj << /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> >> endobj`
  );
  objects.push(...imageObjects);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${object}\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

function getTypeLabel(type) {
  const normalizedType = Number(type);
  return normalizedType === 1 ? "选择题" : normalizedType === 2 ? "填空题" : "解答题";
}

function getQuestionImageMaxHeight(question) {
  return Number(question.question_type) === 3 ? 150 : 108;
}

function stripSubQuestionMarkers(text, subQuestions) {
  let result = String(text || "").replace(/\r/g, "\n").trim();
  const items = Array.isArray(subQuestions) ? subQuestions : [];
  items.forEach((item) => {
    const label = String(item.label || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!label) {
      return;
    }
    const content = String(item.content || "").trim();
    const markerPattern = new RegExp(`(?:^|[\\n\\s；;。])(?:[（(]\\s*${label}\\s*[）)]|${label}\\s*[.．、])\\s*${content.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    result = result.replace(markerPattern, "");
  });
  return result.replace(/\n{3,}/g, "\n\n").trim();
}

function stripOptionMarkers(text, options) {
  let result = String(text || "").replace(/\r/g, "\n").trim();
  const items = Array.isArray(options) ? options : [];
  items.forEach((item) => {
    const label = String(item.label || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const content = String(item.content || "").trim();
    if (!label || !content) {
      return;
    }
    const markerPattern = new RegExp(`(?:^|[\\n\\s；;。，,：:])${label}\\s*[.．、]\\s*${content.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
    result = result.replace(markerPattern, "");
  });
  return result.replace(/\n{3,}/g, "\n\n").trim();
}

function pushQuestionTextLines(lines, question, index, maxChars) {
  const subQuestions = Array.isArray(question.sub_questions) ? question.sub_questions : [];
  if (!subQuestions.length) {
    const options = Array.isArray(question.options) ? question.options : [];
    if (Number(question.question_type) === 1 && options.length) {
      const stem = normalizeMathDisplayText(stripOptionMarkers(question.ocr_content, options));
      wrapText(`${index + 1}. ${stem || "选择题"}`, maxChars).forEach((line) => lines.push(line));
      options.forEach((item) => {
        wrapText(`${item.label}. ${normalizeMathDisplayText(item.content)}`, Math.max(18, maxChars - 2)).forEach((line, lineIndex) => {
          lines.push(lineIndex === 0 ? `  ${line}` : `    ${line}`);
        });
      });
      return;
    }
    wrapText(`${index + 1}. ${normalizeMathDisplayText(question.ocr_content)}`, maxChars).forEach((line) => lines.push(line));
    return;
  }

  const stem = stripSubQuestionMarkers(question.ocr_content, subQuestions);
  const normalizedStem = normalizeMathDisplayText(stem);
  wrapText(`${index + 1}. ${normalizedStem || "多小问题"}`, maxChars).forEach((line) => lines.push(line));
  subQuestions.forEach((item) => {
    const text = `（${item.label}）${normalizeMathDisplayText(item.content)}`;
    wrapText(text, Math.max(18, maxChars - 2)).forEach((line, lineIndex) => {
      lines.push(lineIndex === 0 ? `  ${line}` : `    ${line}`);
    });
  });
}

function estimateBlockHeight(block) {
  const lines = block.lines || [];
  const textHeight = lines.length * 14;
  const stemLineCount = getQuestionStemLineCount(block.question, lines);
  const imageHeight = block.imagePlacement ? stemLineCount * 14 + 8 + block.imagePlacement.height : 0;
  return Math.max(textHeight, imageHeight) + 22;
}

function getQuestionStemLineCount(question, lines) {
  const total = Array.isArray(lines) ? lines.length : 0;
  if (!total) {
    return 1;
  }
  const answerStart = lines.findIndex((line) => /^作答区/.test(String(line || "")));
  const figureHintStart = lines.findIndex((line) => /^图形参考/.test(String(line || "")));
  const markers = [answerStart, figureHintStart].filter((index) => index >= 0);
  return markers.length ? Math.max(1, Math.min(...markers)) : total;
}

function getFigureBelowStemY(block) {
  if (!block.image || !block.imagePlacement) {
    return null;
  }
  const stemLineCount = getQuestionStemLineCount(block.question, block.lines);
  return block.y - Math.max(1, stemLineCount) * 14 - 8 - block.imagePlacement.height;
}

function buildQuestionBlock(question, imageInfo, index, kind) {
  const lines = [];
  const image = imageInfo && imageInfo.image ? imageInfo.image : null;
  const imageMaxWidth = 180;
  const imageMaxHeight = getQuestionImageMaxHeight(question);
  const imagePlacement = image ? buildImagePlacement({
    image,
    maxWidth: imageMaxWidth,
    maxHeight: imageMaxHeight
  }) : null;
  pushQuestionTextLines(lines, question, index, 48);

  if (kind === "answer") {
    lines.push(`标签：${(question.tags || []).join("、") || "-"}`);
    lines.push(`防呆动作：${question.anti_mistake_action || "-"}`);
  } else if (Number(question.question_type) === 3) {
    lines.push("作答区：________________________________________");
    lines.push("_______________________________________________");
  } else {
    lines.push("作答区：____________________");
  }

  if (!image && getQuestionFigureFileId(question) && imageInfo && imageInfo.error) {
    lines.push(`图形参考：图片读取失败（${imageInfo.error}）`);
  } else if (question.image_url) {
    lines.push("图形参考：未单独裁剪图形区域");
  }

  console.log("PDF figure image decision", {
    questionId: question._id,
    questionType: question.question_type,
    imageUrl: question.image_url,
    figureImageUrl: question.figure_image_url || "",
    resolvedFigureFileId: getQuestionFigureFileId(question),
    hasImageFile: Boolean(image),
    showFigure: Boolean(image),
    imageError: imageInfo && imageInfo.error ? imageInfo.error : "",
    mode: getQuestionFigureMode(question)
  });

  return {
    question,
    type: question.question_type,
    lines,
    image,
    imageMaxWidth,
    imageMaxHeight,
    imagePlacement
  };
}

function buildQuestionPages(questions, images, kind) {
  const pages = [{ blocks: [] }];
  let currentPage = pages[0];
  let cursorY = 762;
  let currentType = 0;

  questions.forEach((question, index) => {
    const questionType = Number(question.question_type);
    const typeChanged = questionType !== currentType;
    const block = buildQuestionBlock(question, images[index] || { image: null, error: "IMAGE_NOT_LOADED" }, index, kind);
    const estimatedHeight = estimateBlockHeight(block);
    const headingHeight = typeChanged ? 24 : 0;

    if (cursorY - headingHeight - estimatedHeight < 70 && currentPage.blocks.length > 0) {
      currentPage = { blocks: [] };
      pages.push(currentPage);
      cursorY = 762;
    }

    if (typeChanged) {
      currentType = questionType;
      currentPage.blocks.push({
        lines: [getTypeLabel(currentType)],
        y: cursorY,
        image: null
      });
      cursorY -= headingHeight;
    }

    block.y = cursorY;
    block.imageX = block.image ? 365 : null;
    block.imageY = getFigureBelowStemY(block);
    currentPage.blocks.push(block);
    cursorY -= estimatedHeight;
  });

  return pages.length ? pages : [{ blocks: [] }];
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
    const title = kind === "answer" ? "错题攻克营-分析答案卷" : "错题攻克营-重做空白卷";
    const images = await loadQuestionImages(questions);
    const buffer = buildPdfBuffer({
      title,
      pages: buildQuestionPages(questions, images, kind)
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
