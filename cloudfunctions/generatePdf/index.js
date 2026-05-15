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
  return `${objectNumber} 0 obj << /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace ${image.colorSpace} /BitsPerComponent 8 /Filter ${image.filter} /Length ${image.buffer.length} >> stream\n${image.buffer.toString("latin1")}\nendstream endobj`;
}

async function loadQuestionImages(questions) {
  const images = [];
  for (const question of questions) {
    if (!question.image_url) {
      images.push(null);
      continue;
    }

    try {
      const result = await cloud.downloadFile({ fileID: question.image_url });
      const buffer = result && result.fileContent;
      if (!buffer || buffer.length < 16) {
        images.push(null);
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
        fileId: question.image_url,
        bytes: buffer.length,
        embedded: Boolean(image),
        width: image && image.width,
        height: image && image.height
      });

      images.push(image);
    } catch (error) {
      console.warn("question image skipped in PDF", {
        questionId: question._id,
        message: error.message
      });
      images.push(null);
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
      "BT",
      "/F1 18 Tf 50 790 Td",
      `<${toUtf16BeHex(pageIndex === 0 ? title : `${title} (${pageIndex + 1})`)}> Tj`
    ];
    let cursorY = 762;
    page.lines.forEach((line) => {
      contentLines.push(`0 -22 Td /F1 10 Tf <${toUtf16BeHex(line)}> Tj`);
      cursorY -= 22;
    });
    contentLines.push("ET");

    if (page.image) {
      const imageObjectNumber = nextObjectNumber;
      nextObjectNumber += 1;
      const imageName = `Im${pageIndex + 1}`;
      const maxWidth = 500;
      const maxHeight = 230;
      const scale = Math.min(maxWidth / page.image.width, maxHeight / page.image.height, 1);
      const width = Math.max(1, Math.round(page.image.width * scale));
      const height = Math.max(1, Math.round(page.image.height * scale));
      const y = Math.max(70, cursorY - height - 18);
      xObjectEntries.push(`/${imageName} ${imageObjectNumber} 0 R`);
      contentLines.push(`q ${width} 0 0 ${height} 50 ${y} cm /${imageName} Do Q`);
      imageObjects.push(buildImageXObject(page.image, imageObjectNumber));
    }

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

function buildQuestionPages(questions, images, kind) {
  const pages = [];
  let currentType = 0;
  questions.forEach((question, index) => {
    const lines = [];
    if (question.question_type !== currentType) {
      currentType = question.question_type;
      lines.push(currentType === 1 ? "选择题" : currentType === 2 ? "填空题" : "解答题");
    }

    wrapText(`${index + 1}. ${question.ocr_content}`, 42).forEach((line) => lines.push(line));
    if (kind === "answer") {
      lines.push(`标签：${(question.tags || []).join("、") || "-"}`);
      lines.push(`防呆动作：${question.anti_mistake_action || "-"}`);
      if (Array.isArray(question.ai_steps_cache) && question.ai_steps_cache.length) {
        wrapText(`拆解提示：${question.ai_steps_cache.join(" / ")}`, 42).forEach((line) => lines.push(line));
      }
    } else {
      lines.push("作答区：______________________________");
    }

    pages.push({
      lines: lines.slice(0, 18),
      image: images[index]
    });
  });
  return pages.length ? pages : [{ lines: [], image: null }];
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
