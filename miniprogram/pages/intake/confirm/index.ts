import type { CropDraft } from "../../../types/intake";
import type { OcrQuestionResult, QuestionStatus, QuestionType } from "../../../types/schema";
import { getCropDraft } from "../../../services/intake";
import { questionTypeOptions, recognizeQuestion } from "../../../services/ocr";
import { uploadQuestion } from "../../../services/question";
const { detectSubQuestions, formatQuestionWithSubQuestions } = require("../../../utils/subQuestions");
const { detectQuestionOptions, formatQuestionWithOptions } = require("../../../utils/questionOptions");
const questionListKey = "question.list";

function mergeQuestionList(question: { _id?: string }): void {
  if (!question?._id) {
    return;
  }
  const list = (wx.getStorageSync(questionListKey) as Array<{ _id?: string }>) || [];
  const next = [question, ...list.filter((item) => item && item._id !== question._id)];
  wx.setStorageSync(questionListKey, next);
}

Page({
  data: {
    isRecognizing: false,
    isSaving: false,
    isAutoExtractingFigure: false,
    autoFigureStatus: "idle",
    draft: {
      originalPath: "",
      croppedPath: "",
      fileId: "",
      figureImagePath: "",
      figureImageUrl: ""
    } as CropDraft,
    ocrResult: null as OcrQuestionResult | null,
    ocrContent: "",
    subQuestions: [] as Array<{ label: string; content: string }>,
    options: [] as Array<{ label: string; content: string }>,
    questionType: 3 as QuestionType,
    questionTypeOptions,
    showFigureSection: false
  },
  figureCanvas: null as WechatMiniprogram.Canvas | null,
  figureCtx: null as WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D | null,
  figureDpr: 1,
  figureCanvasWidth: 0,
  figureCanvasHeight: 0,
  autoFigureAttempted: false,
  pageReady: false,
  figureSelectionSkipped: false,
  onLoad() {
    this.refreshDraft();
  },
  onReady() {
    this.pageReady = true;
  },
  onShow() {
    this.refreshDraft();
  },
  refreshDraft() {
    const draft = getCropDraft();
    if (!draft) {
      wx.showToast({
        title: "请先裁剪错题",
        icon: "none"
      });
      wx.navigateBack();
      return;
    }
    this.setData({
      draft,
      showFigureSection: this.shouldShowFigureSection(draft)
    });
  },
  scheduleAutoExtractFigure() {
    return;
  },
  handleImageError() {
    wx.showToast({
      title: "图片加载失败",
      icon: "none"
    });
  },
  handleRetake() {
    wx.navigateBack();
  },
  handleCropFigure() {
    const draft = (this.data as { draft: CropDraft }).draft;
    const sourcePath = draft.croppedPath || draft.originalPath;
    if (!sourcePath) {
      wx.showToast({
        title: "鍥剧墖鏈噯澶囧ソ",
        icon: "none"
      });
      return;
    }

    wx.navigateTo({
      url: `/pages/intake/crop/index?mode=figure&path=${encodeURIComponent(sourcePath)}`
    });
  },
  looksLikeFigureQuestion(ocrData: OcrQuestionResult | null): boolean {
    const text = `${ocrData?.ocr_content || ""} ${(this.data as { ocrContent: string }).ocrContent || ""}`;
    return /如图|下图|图形|几何|三角形|四边形|平行四边形|矩形|正方形|梯形|菱形|圆|半径|直径|弦|扇形|角|线段|直线|射线|平行|垂直|相交|坐标|函数|图像|抛物线|集合|阴影|△|∠|⊙|▱|ABC|ABCD/i.test(text);
  },
  shouldPromptFigureSelection(): boolean {
    const draft = (this.data as { draft: CropDraft }).draft;
    if (draft.figureImageUrl || this.figureSelectionSkipped) {
      return false;
    }
    const data = this.data as { ocrContent: string; ocrResult: OcrQuestionResult | null };
    const text = `${data.ocrContent || ""} ${data.ocrResult?.ocr_content || ""}`;
    return this.looksLikeFigureQuestion({ ocr_content: text } as OcrQuestionResult);
  },
  shouldShowFigureSection(draft = (this.data as { draft: CropDraft }).draft, content = (this.data as { ocrContent: string }).ocrContent): boolean {
    if (draft?.figureImageUrl || draft?.figureImagePath) {
      return true;
    }
    return Boolean(String(content || "").trim()) && this.looksLikeFigureQuestion({ ocr_content: content } as OcrQuestionResult);
  },
  ensureFigureCanvas(): Promise<void> {
    return Promise.reject(new Error("manual figure selection only"));
  },
  loadCanvasImage(filePath: string): Promise<WechatMiniprogram.CanvasImage> {
    return new Promise((resolve, reject) => {
      const image = this.figureCanvas!.createImage();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = filePath;
    });
  },
  drawImageForFigureDetection(image: WechatMiniprogram.CanvasImage): { x: number; y: number; width: number; height: number } {
    const ctx = this.figureCtx!;
    const scale = Math.min(this.figureCanvasWidth / image.width, this.figureCanvasHeight / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    const x = (this.figureCanvasWidth - width) / 2;
    const y = (this.figureCanvasHeight - height) / 2;
    ctx.clearRect(0, 0, this.figureCanvasWidth, this.figureCanvasHeight);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, this.figureCanvasWidth, this.figureCanvasHeight);
    ctx.drawImage(image, x, y, width, height);
    return { x, y, width, height };
  },
  detectFigureRect(layout: { x: number; y: number; width: number; height: number }) {
    const ctx = this.figureCtx;
    if (!ctx || !layout) {
      return null;
    }

    const dpr = this.figureDpr || 1;
    const sampleX = Math.max(0, Math.round(layout.x * dpr));
    const sampleY = Math.max(0, Math.round(layout.y * dpr));
    const sampleWidth = Math.max(1, Math.round(layout.width * dpr));
    const sampleHeight = Math.max(1, Math.round(layout.height * dpr));
    const imageData = ctx.getImageData(sampleX, sampleY, sampleWidth, sampleHeight);
    const data = imageData.data;
    const strokeRect = this.detectFigureRectByStrokes({
      data,
      sampleWidth,
      sampleHeight,
      layout,
      dpr
    });
    if (strokeRect) {
      return strokeRect;
    }

    const cell = Math.max(7, Math.round(Math.min(sampleWidth, sampleHeight) / 74));
    const cols = Math.ceil(sampleWidth / cell);
    const rows = Math.ceil(sampleHeight / cell);
    const active = new Uint8Array(cols * rows);
    const densities = new Float32Array(cols * rows);

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        let ink = 0;
        let total = 0;
        const startX = col * cell;
        const startY = row * cell;
        const endX = Math.min(sampleWidth, startX + cell);
        const endY = Math.min(sampleHeight, startY + cell);
        for (let y = startY; y < endY; y += 1) {
          for (let x = startX; x < endX; x += 1) {
            const index = (y * sampleWidth + x) * 4;
            const gray = data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
            if (gray < 176) {
              ink += 1;
            }
            total += 1;
          }
        }
        const density = total ? ink / total : 0;
        const key = row * cols + col;
        densities[key] = density;
        if (density > 0.035 && density < 0.78) {
          active[key] = 1;
        }
      }
    }

    const visited = new Uint8Array(cols * rows);
    let best: { minCol: number; maxCol: number; minRow: number; maxRow: number; score: number } | null = null;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const startKey = row * cols + col;
        if (!active[startKey] || visited[startKey]) {
          continue;
        }

        const queue = [{ col, row }];
        visited[startKey] = 1;
        let minCol = col;
        let maxCol = col;
        let minRow = row;
        let maxRow = row;
        let count = 0;
        let densitySum = 0;

        for (let cursor = 0; cursor < queue.length; cursor += 1) {
          const item = queue[cursor];
          const key = item.row * cols + item.col;
          count += 1;
          densitySum += densities[key];
          minCol = Math.min(minCol, item.col);
          maxCol = Math.max(maxCol, item.col);
          minRow = Math.min(minRow, item.row);
          maxRow = Math.max(maxRow, item.row);

          [
            { col: item.col + 1, row: item.row },
            { col: item.col - 1, row: item.row },
            { col: item.col, row: item.row + 1 },
            { col: item.col, row: item.row - 1 }
          ].forEach((next) => {
            if (next.col < 0 || next.row < 0 || next.col >= cols || next.row >= rows) {
              return;
            }
            const nextKey = next.row * cols + next.col;
            if (active[nextKey] && !visited[nextKey]) {
              visited[nextKey] = 1;
              queue.push(next);
            }
          });
        }

        const boxCols = maxCol - minCol + 1;
        const boxRows = maxRow - minRow + 1;
        const widthRatio = boxCols / cols;
        const heightRatio = boxRows / rows;
        if (count < 6 || widthRatio > 0.76 || heightRatio > 0.7 || widthRatio < 0.08 || heightRatio < 0.05) {
          continue;
        }

        const centerX = (minCol + maxCol + 1) / 2 / cols;
        const centerY = (minRow + maxRow + 1) / 2 / rows;
        const positionWeight = (centerX > 0.42 ? 1.35 : 0.82) * (centerY > 0.22 ? 1.12 : 0.86);
        const shapeWeight = Math.min(1.4, Math.sqrt(widthRatio * heightRatio) * 3);
        const densityWeight = Math.min(1.25, Math.max(0.7, densitySum / count * 3.2));
        const score = count * positionWeight * shapeWeight * densityWeight;

        if (!best || score > best.score) {
          best = { minCol, maxCol, minRow, maxRow, score };
        }
      }
    }

    if (!best) {
      best = this.detectFigureRectByDensity({ active, densities, cols, rows });
    }

    if (!best) {
      return null;
    }

    const padding = Math.max(12, cell * 3);
    const left = Math.max(0, best.minCol * cell - padding) / dpr;
    const top = Math.max(0, best.minRow * cell - padding) / dpr;
    const right = Math.min(sampleWidth, (best.maxCol + 1) * cell + padding) / dpr;
    const bottom = Math.min(sampleHeight, (best.maxRow + 1) * cell + padding) / dpr;
    const rect = {
      x: layout.x + left,
      y: layout.y + top,
      width: right - left,
      height: bottom - top
    };

    if (rect.width < 72 || rect.height < 52 || rect.width > layout.width * 0.78 || rect.height > layout.height * 0.72) {
      return null;
    }
    return rect;
  },
  detectFigureRectByStrokes({
    data,
    sampleWidth,
    sampleHeight,
    layout,
    dpr
  }: {
    data: Uint8ClampedArray;
    sampleWidth: number;
    sampleHeight: number;
    layout: { x: number; y: number; width: number; height: number };
    dpr: number;
  }) {
    const pixelCount = sampleWidth * sampleHeight;
    const luminance = new Uint8Array(pixelCount);
    for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
      luminance[pixel] = Math.round(data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114);
    }

    const bgBlock = Math.max(28, Math.round(Math.min(sampleWidth, sampleHeight) / 9));
    const bgCols = Math.ceil(sampleWidth / bgBlock);
    const bgRows = Math.ceil(sampleHeight / bgBlock);
    const backgrounds = new Uint8Array(bgCols * bgRows);
    for (let by = 0; by < bgRows; by += 1) {
      for (let bx = 0; bx < bgCols; bx += 1) {
        const samples: number[] = [];
        const startX = bx * bgBlock;
        const startY = by * bgBlock;
        const endX = Math.min(sampleWidth, startX + bgBlock);
        const endY = Math.min(sampleHeight, startY + bgBlock);
        for (let y = startY; y < endY; y += 3) {
          for (let x = startX; x < endX; x += 3) {
            const value = luminance[y * sampleWidth + x];
            if (value > 92) {
              samples.push(value);
            }
          }
        }
        if (samples.length) {
          samples.sort((a, b) => a - b);
          backgrounds[by * bgCols + bx] = Math.max(205, samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.82))]);
        } else {
          backgrounds[by * bgCols + bx] = 238;
        }
      }
    }

    const cell = Math.max(5, Math.round(Math.min(sampleWidth, sampleHeight) / 118));
    const cols = Math.ceil(sampleWidth / cell);
    const rows = Math.ceil(sampleHeight / cell);
    const active = new Uint8Array(cols * rows);

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        let ink = 0;
        let total = 0;
        const startX = col * cell;
        const startY = row * cell;
        const endX = Math.min(sampleWidth, startX + cell);
        const endY = Math.min(sampleHeight, startY + cell);
        for (let y = startY; y < endY; y += 1) {
          const bgY = Math.min(bgRows - 1, Math.floor(y / bgBlock));
          for (let x = startX; x < endX; x += 1) {
            const pixel = y * sampleWidth + x;
            const bgX = Math.min(bgCols - 1, Math.floor(x / bgBlock));
            const background = backgrounds[bgY * bgCols + bgX] || 238;
            const gray = luminance[pixel];
            if (gray < background - 24 || gray < 152) {
              ink += 1;
            }
            total += 1;
          }
        }
        const density = total ? ink / total : 0;
        if (ink >= 2 && density > 0.035 && density < 0.62) {
          active[row * cols + col] = 1;
        }
      }
    }

    const visited = new Uint8Array(cols * rows);
    const components: Array<{
      minCol: number;
      maxCol: number;
      minRow: number;
      maxRow: number;
      centerX: number;
      centerY: number;
      score: number;
    }> = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const startKey = row * cols + col;
        if (!active[startKey] || visited[startKey]) {
          continue;
        }

        const queue = [{ col, row }];
        const cells: Array<{ col: number; row: number }> = [];
        visited[startKey] = 1;
        let minCol = col;
        let maxCol = col;
        let minRow = row;
        let maxRow = row;

        for (let cursor = 0; cursor < queue.length; cursor += 1) {
          const item = queue[cursor];
          cells.push(item);
          minCol = Math.min(minCol, item.col);
          maxCol = Math.max(maxCol, item.col);
          minRow = Math.min(minRow, item.row);
          maxRow = Math.max(maxRow, item.row);

          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              if (dx === 0 && dy === 0) {
                continue;
              }
              const nextCol = item.col + dx;
              const nextRow = item.row + dy;
              if (nextCol < 0 || nextRow < 0 || nextCol >= cols || nextRow >= rows) {
                continue;
              }
              const nextKey = nextRow * cols + nextCol;
              if (active[nextKey] && !visited[nextKey]) {
                visited[nextKey] = 1;
                queue.push({ col: nextCol, row: nextRow });
              }
            }
          }
        }

        const boxCols = maxCol - minCol + 1;
        const boxRows = maxRow - minRow + 1;
        const widthRatio = boxCols / cols;
        const heightRatio = boxRows / rows;
        const cellCount = cells.length;
        if (cellCount < 5 || widthRatio > 0.82 || heightRatio > 0.78 || widthRatio < 0.035 || heightRatio < 0.025) {
          continue;
        }
        if (boxRows <= 3 && boxCols >= 10) {
          continue;
        }

        const rowRuns: Record<number, number> = {};
        const colRuns: Record<number, number> = {};
        cells.forEach((item) => {
          rowRuns[item.row] = (rowRuns[item.row] || 0) + 1;
          colRuns[item.col] = (colRuns[item.col] || 0) + 1;
        });
        const maxRowRun = Math.max(...Object.keys(rowRuns).map((key) => rowRuns[Number(key)]));
        const maxColRun = Math.max(...Object.keys(colRuns).map((key) => colRuns[Number(key)]));
        const centerX = (minCol + maxCol + 1) / 2 / cols;
        const centerY = (minRow + maxRow + 1) / 2 / rows;
        const lineScore = Math.max(maxRowRun / Math.max(1, boxCols), maxColRun / Math.max(1, boxRows));
        const positionWeight = (centerX > 0.38 ? 1.32 : 0.88) * (centerY > 0.18 ? 1.12 : 0.9);
        const sizeWeight = Math.min(2.2, Math.sqrt(widthRatio * heightRatio) * 4.2);
        const runWeight = 0.8 + lineScore;
        const score = (cellCount + maxRowRun * 2.2 + maxColRun * 2.2) * positionWeight * sizeWeight * runWeight;
        components.push({
          minCol,
          maxCol,
          minRow,
          maxRow,
          centerX,
          centerY,
          score
        });
      }
    }

    components.sort((a, b) => b.score - a.score);
    const best = components[0];
    if (!best) {
      console.log("auto figure stroke detect none", { cols, rows });
      return null;
    }

    let minCol = best.minCol;
    let maxCol = best.maxCol;
    let minRow = best.minRow;
    let maxRow = best.maxRow;
    components.slice(1, 8).forEach((item) => {
      const nearX = Math.abs(item.centerX - best.centerX) < 0.28;
      const nearY = Math.abs(item.centerY - best.centerY) < 0.24;
      if (nearX && nearY && item.score > best.score * 0.24) {
        minCol = Math.min(minCol, item.minCol);
        maxCol = Math.max(maxCol, item.maxCol);
        minRow = Math.min(minRow, item.minRow);
        maxRow = Math.max(maxRow, item.maxRow);
      }
    });

    const padding = Math.max(12, cell * 4);
    const left = Math.max(0, minCol * cell - padding) / dpr;
    const top = Math.max(0, minRow * cell - padding) / dpr;
    const right = Math.min(sampleWidth, (maxCol + 1) * cell + padding) / dpr;
    const bottom = Math.min(sampleHeight, (maxRow + 1) * cell + padding) / dpr;
    const rect = {
      x: layout.x + left,
      y: layout.y + top,
      width: right - left,
      height: bottom - top
    };

    if (rect.width < 54 || rect.height < 42 || rect.width > layout.width * 0.82 || rect.height > layout.height * 0.78) {
      console.log("auto figure stroke rect rejected", rect);
      return null;
    }

    console.log("auto figure stroke rect", {
      rect,
      components: components.length,
      bestScore: best.score
    });
    return rect;
  },
  detectFigureRectByDensity({
    active,
    densities,
    cols,
    rows
  }: {
    active: Uint8Array;
    densities: Float32Array;
    cols: number;
    rows: number;
  }) {
    const candidates: Array<{ col: number; row: number; score: number }> = [];
    for (let row = Math.floor(rows * 0.16); row < rows; row += 1) {
      for (let col = Math.floor(cols * 0.24); col < cols; col += 1) {
        const key = row * cols + col;
        if (!active[key]) {
          continue;
        }
        const centerX = (col + 0.5) / cols;
        const centerY = (row + 0.5) / rows;
        const score = densities[key] * (centerX > 0.42 ? 1.35 : 0.85) * (centerY > 0.22 ? 1.16 : 0.9);
        candidates.push({ col, row, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const selected = candidates.slice(0, Math.max(10, Math.round(candidates.length * 0.22)));
    if (selected.length < 5) {
      return null;
    }

    let minCol = cols;
    let maxCol = 0;
    let minRow = rows;
    let maxRow = 0;
    selected.forEach((item) => {
      minCol = Math.min(minCol, item.col);
      maxCol = Math.max(maxCol, item.col);
      minRow = Math.min(minRow, item.row);
      maxRow = Math.max(maxRow, item.row);
    });

    const widthRatio = (maxCol - minCol + 1) / cols;
    const heightRatio = (maxRow - minRow + 1) / rows;
    if (widthRatio > 0.78 || heightRatio > 0.72 || widthRatio < 0.08 || heightRatio < 0.05) {
      return null;
    }

    return {
      minCol,
      maxCol,
      minRow,
      maxRow,
      score: selected.reduce((sum, item) => sum + item.score, 0)
    };
  },
  cleanFigureBackground(rect: { x: number; y: number; width: number; height: number }) {
    const ctx = this.figureCtx;
    if (!ctx) {
      return;
    }

    const dpr = this.figureDpr || 1;
    const x = Math.max(0, Math.round(rect.x * dpr));
    const y = Math.max(0, Math.round(rect.y * dpr));
    const canvasPixelWidth = this.figureCanvas ? this.figureCanvas.width : Math.round(this.figureCanvasWidth * dpr);
    const canvasPixelHeight = this.figureCanvas ? this.figureCanvas.height : Math.round(this.figureCanvasHeight * dpr);
    const width = Math.max(1, Math.min(canvasPixelWidth - x, Math.round(rect.width * dpr)));
    const height = Math.max(1, Math.min(canvasPixelHeight - y, Math.round(rect.height * dpr)));
    const imageData = ctx.getImageData(x, y, width, height);
    const data = imageData.data;
    const luminance = new Uint8Array(width * height);
    const blockSize = Math.max(18, Math.round(Math.min(width, height) / 10));
    const blockCols = Math.ceil(width / blockSize);
    const blockRows = Math.ceil(height / blockSize);
    const backgrounds = new Uint8Array(blockCols * blockRows);

    for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
      luminance[pixel] = Math.round(data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114);
    }

    for (let blockY = 0; blockY < blockRows; blockY += 1) {
      for (let blockX = 0; blockX < blockCols; blockX += 1) {
        const samples: number[] = [];
        const startX = blockX * blockSize;
        const startY = blockY * blockSize;
        const endX = Math.min(width, startX + blockSize);
        const endY = Math.min(height, startY + blockSize);
        for (let yy = startY; yy < endY; yy += 1) {
          for (let xx = startX; xx < endX; xx += 1) {
            const value = luminance[yy * width + xx];
            if (value > 95) {
              samples.push(value);
            }
          }
        }
        if (samples.length) {
          samples.sort((a, b) => a - b);
          const percentileIndex = Math.min(samples.length - 1, Math.floor(samples.length * 0.82));
          backgrounds[blockY * blockCols + blockX] = Math.max(218, samples[percentileIndex]);
        } else {
          backgrounds[blockY * blockCols + blockX] = 242;
        }
      }
    }

    for (let index = 0, pixel = 0; index < data.length; index += 4, pixel += 1) {
      const red = data[index];
      const green = data[index + 1];
      const blue = data[index + 2];
      const px = pixel % width;
      const py = Math.floor(pixel / width);
      const blockX = Math.min(blockCols - 1, Math.floor(px / blockSize));
      const blockY = Math.min(blockRows - 1, Math.floor(py / blockSize));
      const background = Math.max(218, backgrounds[blockY * blockCols + blockX] || 242);
      const gray = luminance[pixel];
      const max = Math.max(red, green, blue);
      const min = Math.min(red, green, blue);
      const chroma = max - min;
      const inkScore = background - gray;

      if (gray > background - 18 || gray > 232) {
        data[index] = 255;
        data[index + 1] = 255;
        data[index + 2] = 255;
      } else if (inkScore > 28 || gray < 155 || chroma > 42) {
        const factor = gray < 110 ? 0.72 : 0.84;
        data[index] = Math.max(0, Math.round(red * factor));
        data[index + 1] = Math.max(0, Math.round(green * factor));
        data[index + 2] = Math.max(0, Math.round(blue * factor));
      } else {
        const blend = 0.84;
        data[index] = Math.min(255, Math.round(red * (1 - blend) + 255 * blend));
        data[index + 1] = Math.min(255, Math.round(green * (1 - blend) + 255 * blend));
        data[index + 2] = Math.min(255, Math.round(blue * (1 - blend) + 255 * blend));
      }
    }
    ctx.putImageData(imageData, x, y);
  },
  figureCanvasToTempFilePath(rect: { x: number; y: number; width: number; height: number }): Promise<string> {
    return new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas: this.figureCanvas || undefined,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        destWidth: Math.round(rect.width * 2),
        destHeight: Math.round(rect.height * 2),
        fileType: "jpg",
        quality: 0.92,
        success: (res) => resolve(res.tempFilePath),
        fail: reject
      });
    });
  },
  uploadFigureImage(filePath: string): Promise<string> {
    if (!wx.cloud) {
      return Promise.resolve("");
    }
    return wx.cloud.uploadFile({
      cloudPath: `questions/${Date.now()}-${Math.random().toString(36).slice(2)}-figure.jpg`,
      filePath
    }).then((res) => res.fileID);
  },
  autoExtractFigure(ocrData: OcrQuestionResult | null, force = false) {
    return;
    const draft = (this.data as { draft: CropDraft }).draft;
    const sourcePath = draft.croppedPath || draft.originalPath;
    if (!sourcePath || draft.figureImageUrl || (!force && !this.looksLikeFigureQuestion(ocrData))) {
      return;
    }

    this.setData({ isAutoExtractingFigure: true, autoFigureStatus: "detecting" });
    this.ensureFigureCanvas()
      .then(() => this.loadCanvasImage(sourcePath))
      .then((image) => {
        const layout = this.drawImageForFigureDetection(image);
        const rect = this.detectFigureRect(layout);
        if (!rect) {
          this.setData({ autoFigureStatus: "none" });
          throw new Error("no figure rect detected");
        }
        return this.figureCanvasToTempFilePath(rect);
      })
      .then((tempFilePath) => this.uploadFigureImage(tempFilePath).then((fileId) => ({ tempFilePath, fileId })))
      .then(({ tempFilePath, fileId }) => {
        if (!fileId) {
          return;
        }
        const nextDraft = {
          ...((this.data as { draft: CropDraft }).draft),
          figureImagePath: tempFilePath,
          figureImageUrl: fileId
        };
        wx.setStorageSync("intake.cropDraft", nextDraft);
        this.setData({ draft: nextDraft, autoFigureStatus: "done" });
      })
      .catch((error) => {
        console.warn("auto extract figure skipped", JSON.stringify(error));
        if ((this.data as { autoFigureStatus: string }).autoFigureStatus !== "none") {
          this.setData({ autoFigureStatus: "failed" });
        }
      })
      .finally(() => {
        this.setData({ isAutoExtractingFigure: false });
      });
  },
  async handleNext() {
    const data = this.data as {
      draft: CropDraft;
      ocrResult: OcrQuestionResult | null;
      ocrContent: string;
      questionType: QuestionType;
    };

    if (data.ocrResult) {
      if (this.shouldPromptFigureSelection()) {
        wx.showModal({
          title: "先单独选取图形",
          content: "这道题看起来包含图形。请先只框住几何图、集合图或坐标图，PDF 会自动与识别题干组合。",
          confirmText: "去选图形",
          cancelText: "仍然保存",
          success: (res) => {
            if (res.confirm) {
              this.handleCropFigure();
              return;
            }
            this.figureSelectionSkipped = true;
            this.showMistakeTypeDialog(data);
          }
        });
        return;
      }
      this.showMistakeTypeDialog(data);
      return;
    }

    this.setData({ isRecognizing: true });
    try {
      const result = await recognizeQuestion(data.draft.fileId);
      this.setData({
        ocrResult: result,
        ocrContent: result.ocr_content,
        subQuestions: detectSubQuestions(result.ocr_content),
        options: detectQuestionOptions(result.ocr_content),
        questionType: result.question_type,
        showFigureSection: this.shouldShowFigureSection(data.draft, result.ocr_content)
      });
    } catch (error) {
      wx.showToast({
        title: "识别失败，请重试",
        icon: "none"
      });
    } finally {
      this.setData({ isRecognizing: false });
    }
  },
  handleOcrInput(event: WechatMiniprogram.Input) {
    const content = event.detail.value;
    this.setData({
      ocrContent: content,
      subQuestions: detectSubQuestions(content),
      options: detectQuestionOptions(content),
      showFigureSection: this.shouldShowFigureSection((this.data as { draft: CropDraft }).draft, content)
    });
  },
  handleTypeChange(event: WechatMiniprogram.BaseEvent) {
    const value = Number(event.currentTarget.dataset.value) as QuestionType;
    this.setData({
      questionType: value
    });
  },
  showMistakeTypeDialog(data: { draft: CropDraft; ocrContent: string; questionType: QuestionType }) {
    wx.showActionSheet({
      itemList: ["粗心失误，直接归档", "真不会，进入拆解"],
      success: async (res) => {
        const status: QuestionStatus = res.tapIndex === 0 ? 0 : 1;
        await this.saveQuestion(data, status);
      }
    });
  },
  async saveQuestion(data: { draft: CropDraft; ocrContent: string; questionType: QuestionType }, status: QuestionStatus) {
    const detectedSubQuestions = detectSubQuestions(data.ocrContent);
    const currentData = this.data as { subQuestions: Array<{ label: string; content: string }>; options: Array<{ label: string; content: string }> };
    const subQuestions = currentData.subQuestions && currentData.subQuestions.length ? currentData.subQuestions : detectedSubQuestions;
    const detectedOptions = detectQuestionOptions(data.ocrContent);
    const options = currentData.options && currentData.options.length ? currentData.options : detectedOptions;
    const contentWithOptions = Number(data.questionType) === 1 ? formatQuestionWithOptions(data.ocrContent, options) : data.ocrContent;
    const content = formatQuestionWithSubQuestions(contentWithOptions, subQuestions);
    if (!content) {
      wx.showToast({
        title: "请先确认题干文本",
        icon: "none"
      });
      return;
    }

    this.setData({ isSaving: true });
    try {
      console.log("saving question figure image", {
        hasFigureImage: Boolean(data.draft.figureImageUrl),
        figureImageUrl: data.draft.figureImageUrl || ""
      });
      const question = await uploadQuestion({
        image_url: data.draft.fileId,
        figure_image_url: data.draft.figureImageUrl || "",
        ocr_content: content,
        sub_questions: subQuestions,
        options,
        question_type: data.questionType,
        subject: "math",
        status
      });
      mergeQuestionList(question);

      if (status === 0) {
        wx.showModal({
          title: "已归档",
          content: "这道题已按粗心失误归档，不进入复习和组卷。",
          showCancel: false,
          success: () => {
            wx.switchTab({ url: "/pages/home/index" });
          }
        });
        return;
      }

      wx.navigateTo({
        url: `/pages/analyze/socratic/index?id=${encodeURIComponent(question._id)}`
      });
    } catch (error) {
      wx.showToast({
        title: "保存失败，请重试",
        icon: "none"
      });
    } finally {
      this.setData({ isSaving: false });
    }
  }
});
