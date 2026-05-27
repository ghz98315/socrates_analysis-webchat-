import type { CropPoint } from "../../../types/intake";

interface ImageLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
}

const hitRadius = 28;
const minCropSize = 40;
const cropDraftKey = "intake.cropDraft";
type CropEdge = "left" | "right" | "top" | "bottom";
type CropMode = "question" | "figure";

Page({
  data: {
    isProcessing: false,
    imagePath: "",
    rotation: 0,
    mode: "question" as CropMode,
    questionId: ""
  },

  imagePath: "",
  cropMode: "question" as CropMode,
  questionId: "",
  canvas: null as WechatMiniprogram.Canvas | null,
  ctx: null as WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D | null,
  image: null as WechatMiniprogram.CanvasImage | null,
  dpr: 1,
  canvasWidth: 0,
  canvasHeight: 0,
  canvasRect: null as { left: number; top: number } | null,
  imageLayout: null as ImageLayout | null,
  points: [] as CropPoint[],
  activeEdgeId: "" as CropEdge | "",

  onLoad(query: Record<string, string>) {
    this.imagePath = decodeURIComponent(query.path || "");
    this.cropMode = query.mode === "figure" ? "figure" : "question";
    this.questionId = String(query.questionId || "");
    if (!this.imagePath) {
      wx.showToast({
        title: "图片路径无效",
        icon: "none"
      });
      wx.navigateBack();
      return;
    }

    this.setData({ imagePath: this.imagePath, mode: this.cropMode, questionId: this.questionId });
    this.initCanvas();
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select("#cropCanvas")
      .fields({ node: true, size: true, rect: true })
      .exec((res) => {
        const nodeInfo = res[0];
        const canvas = nodeInfo?.node as WechatMiniprogram.Canvas | undefined;
        if (!canvas) {
          wx.showToast({
            title: "裁剪画布初始化失败",
            icon: "none"
          });
          return;
        }

        const dpr = wx.getSystemInfoSync().pixelRatio || 1;
        this.dpr = dpr;
        this.canvasWidth = nodeInfo.width || 347;
        this.canvasHeight = nodeInfo.height || 450;
        this.canvasRect = {
          left: nodeInfo.left || 0,
          top: nodeInfo.top || 0
        };

        canvas.width = Math.round(this.canvasWidth * dpr);
        canvas.height = Math.round(this.canvasHeight * dpr);
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);

        this.canvas = canvas;
        this.ctx = ctx;
        this.loadImage();
      });
  },

  loadImage() {
    if (!this.canvas || !this.ctx) {
      return;
    }

    const image = this.canvas.createImage();
    image.onload = () => {
      this.image = image;
      this.updateImageLayout();
      this.resetPoints();
    };
    image.onerror = () => {
      wx.showToast({
        title: "图片加载失败",
        icon: "none"
      });
    };
    image.src = this.imagePath;
  },

  updateImageLayout() {
    if (!this.image) {
      return;
    }

    const rotated = this.data.rotation % 180 !== 0;
    const naturalWidth = rotated ? this.image.height : this.image.width;
    const naturalHeight = rotated ? this.image.width : this.image.height;
    const scale = Math.min(this.canvasWidth / naturalWidth, this.canvasHeight / naturalHeight);
    const width = naturalWidth * scale;
    const height = naturalHeight * scale;
    const x = (this.canvasWidth - width) / 2;
    const y = (this.canvasHeight - height) / 2;

    this.imageLayout = {
      x,
      y,
      width,
      height,
      naturalWidth,
      naturalHeight
    };
  },

  resetPoints() {
    const layout = this.imageLayout;
    if (!layout) {
      return;
    }

    const inset = Math.min(22, layout.width * 0.08, layout.height * 0.08);
    const autoRect = null;
    if (autoRect) {
      this.setPointsFromRect(autoRect);
    } else {
      this.points = [
        { id: "lt", x: layout.x + inset, y: layout.y + inset },
        { id: "rt", x: layout.x + layout.width - inset, y: layout.y + inset },
        { id: "rb", x: layout.x + layout.width - inset, y: layout.y + layout.height - inset },
        { id: "lb", x: layout.x + inset, y: layout.y + layout.height - inset }
      ];
    }
    this.draw();
  },

  detectFigureRect(layout: ImageLayout): { x: number; y: number; width: number; height: number } | null {
    const ctx = this.ctx;
    const image = this.image;
    if (!ctx || !image || !layout || this.data.rotation !== 0) {
      return null;
    }

    ctx.save();
    this.drawCleanImage();
    try {
      const dpr = this.dpr || 1;
      const sampleX = Math.max(0, Math.round(layout.x * dpr));
      const sampleY = Math.max(0, Math.round(layout.y * dpr));
      const sampleWidth = Math.max(1, Math.round(layout.width * dpr));
      const sampleHeight = Math.max(1, Math.round(layout.height * dpr));
      const imageData = ctx.getImageData(sampleX, sampleY, sampleWidth, sampleHeight);
      const data = imageData.data;
      const cell = Math.max(6, Math.round(Math.min(sampleWidth, sampleHeight) / 72));
      const cols = Math.ceil(sampleWidth / cell);
      const rows = Math.ceil(sampleHeight / cell);
      const scored: Array<{ col: number; row: number; score: number }> = [];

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
              if (gray < 168) {
                ink += 1;
              }
              total += 1;
            }
          }
          const density = total ? ink / total : 0;
          if (density > 0.06) {
            const xWeight = col > cols * 0.45 ? 1.25 : 0.82;
            const yWeight = row > rows * 0.32 ? 1.15 : 0.9;
            scored.push({
              col,
              row,
              score: density * xWeight * yWeight
            });
          }
        }
      }

      scored.sort((a, b) => b.score - a.score);
      const selected = scored.slice(0, Math.max(12, Math.round(scored.length * 0.28)));
      if (selected.length < 6) {
        return null;
      }

      let minCol = cols;
      let minRow = rows;
      let maxCol = 0;
      let maxRow = 0;
      selected.forEach((item) => {
        minCol = Math.min(minCol, item.col);
        minRow = Math.min(minRow, item.row);
        maxCol = Math.max(maxCol, item.col);
        maxRow = Math.max(maxRow, item.row);
      });

      const padding = Math.max(10, cell * 2);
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

      if (rect.width < minCropSize * 1.5 || rect.height < minCropSize * 1.2 || rect.width > layout.width * 0.88 || rect.height > layout.height * 0.88) {
        return null;
      }
      return rect;
    } catch (error) {
      console.warn("detect figure rect skipped", JSON.stringify(error));
      return null;
    } finally {
      ctx.restore();
    }
  },

  draw() {
    const ctx = this.ctx;
    const image = this.image;
    const layout = this.imageLayout;
    if (!ctx || !image || !layout) {
      return;
    }

    ctx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
    this.drawRotatedImage(ctx, image, layout);

    ctx.fillStyle = "rgba(16, 20, 24, 0.48)";
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
    this.drawCropArea(ctx);
  },

  drawCleanImage() {
    const ctx = this.ctx;
    const image = this.image;
    const layout = this.imageLayout;
    if (!ctx || !image || !layout) {
      return;
    }

    ctx.clearRect(0, 0, this.canvasWidth, this.canvasHeight);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);
    this.drawRotatedImage(ctx, image, layout);
  },

  drawRotatedImage(
    ctx: WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D,
    image: WechatMiniprogram.CanvasImage,
    layout: ImageLayout
  ) {
    const rotation = this.data.rotation;
    ctx.save();
    ctx.translate(layout.x + layout.width / 2, layout.y + layout.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);

    if (rotation % 180 === 0) {
      ctx.drawImage(image, -layout.width / 2, -layout.height / 2, layout.width, layout.height);
    } else {
      ctx.drawImage(image, -layout.height / 2, -layout.width / 2, layout.height, layout.width);
    }
    ctx.restore();
  },

  drawCropArea(ctx: WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D) {
    const points = this.points;
    if (points.length !== 4 || !this.image || !this.imageLayout) {
      return;
    }

    const rect = this.getCropRect();

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    ctx.clip();
    this.drawRotatedImage(ctx, this.image, this.imageLayout);
    ctx.restore();

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#E3F9E5";
    ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

    this.drawEdgeHandles(ctx, rect);
  },

  drawEdgeHandles(ctx: WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D, rect: { x: number; y: number; width: number; height: number }) {
    const handleLength = 46;
    const handleThickness = 8;
    const handles = [
      { x: rect.x + rect.width / 2 - handleLength / 2, y: rect.y - handleThickness / 2, width: handleLength, height: handleThickness },
      { x: rect.x + rect.width / 2 - handleLength / 2, y: rect.y + rect.height - handleThickness / 2, width: handleLength, height: handleThickness },
      { x: rect.x - handleThickness / 2, y: rect.y + rect.height / 2 - handleLength / 2, width: handleThickness, height: handleLength },
      { x: rect.x + rect.width - handleThickness / 2, y: rect.y + rect.height / 2 - handleLength / 2, width: handleThickness, height: handleLength }
    ];

    handles.forEach((handle) => {
      ctx.beginPath();
      ctx.rect(handle.x, handle.y, handle.width, handle.height);
      ctx.fillStyle = "#E3F9E5";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#196B3A";
      ctx.stroke();
    });
  },

  handleTouchStart(event: WechatMiniprogram.TouchEvent) {
    const touch = event.touches[0];
    if (!touch) {
      return;
    }

    const position = this.getTouchPosition(touch);
    this.activeEdgeId = this.findNearestEdge(position.x, position.y);
  },

  handleTouchMove(event: WechatMiniprogram.TouchEvent) {
    if (!this.activeEdgeId || !this.imageLayout) {
      return;
    }

    const touch = event.touches[0];
    if (!touch) {
      return;
    }

    const position = this.getTouchPosition(touch);
    const layout = this.imageLayout;
    const rect = this.getCropRect();
    let left = rect.x;
    let top = rect.y;
    let right = rect.x + rect.width;
    let bottom = rect.y + rect.height;
    const x = Math.max(layout.x, Math.min(layout.x + layout.width, position.x));
    const y = Math.max(layout.y, Math.min(layout.y + layout.height, position.y));

    if (this.activeEdgeId === "left") {
      left = Math.min(x, right - minCropSize);
    } else if (this.activeEdgeId === "right") {
      right = Math.max(x, left + minCropSize);
    } else if (this.activeEdgeId === "top") {
      top = Math.min(y, bottom - minCropSize);
    } else if (this.activeEdgeId === "bottom") {
      bottom = Math.max(y, top + minCropSize);
    }

    this.setPointsFromRect({ x: left, y: top, width: right - left, height: bottom - top });
    this.draw();
  },

  handleTouchEnd() {
    this.activeEdgeId = "";
  },

  getTouchPosition(touch: WechatMiniprogram.Touch): { x: number; y: number } {
    if (typeof touch.x === "number" && typeof touch.y === "number") {
      return {
        x: touch.x,
        y: touch.y
      };
    }

    const rect = this.canvasRect || { left: 0, top: 0 };
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
  },

  findNearestEdge(x: number, y: number): CropEdge | "" {
    const rect = this.getCropRect();
    const edges: Array<{ id: CropEdge; distance: number; inRange: boolean }> = [
      { id: "left", distance: Math.abs(x - rect.x), inRange: y >= rect.y - hitRadius && y <= rect.y + rect.height + hitRadius },
      { id: "right", distance: Math.abs(x - (rect.x + rect.width)), inRange: y >= rect.y - hitRadius && y <= rect.y + rect.height + hitRadius },
      { id: "top", distance: Math.abs(y - rect.y), inRange: x >= rect.x - hitRadius && x <= rect.x + rect.width + hitRadius },
      { id: "bottom", distance: Math.abs(y - (rect.y + rect.height)), inRange: x >= rect.x - hitRadius && x <= rect.x + rect.width + hitRadius }
    ]
      .filter((edge) => edge.inRange && edge.distance <= hitRadius)
      .sort((a, b) => a.distance - b.distance);

    return edges[0]?.id || "";
  },

  handleRotate() {
    const rotation = (this.data.rotation + 90) % 360;
    this.setData({ rotation }, () => {
      this.updateImageLayout();
      this.resetPoints();
    });
  },

  handleReset() {
    this.resetPoints();
  },

  handleRetake() {
    wx.navigateBack();
  },

  handleUseOriginal() {
    if (!this.canvas || !this.imageLayout || this.data.rotation === 0) {
      this.uploadAndContinue(this.imagePath, this.imagePath, false);
      return;
    }

    this.setData({ isProcessing: true });
    this.drawCleanImage();
    this.canvasToTempFilePath(this.getFullImageRect())
      .then((tempFilePath) => {
        this.draw();
        return this.uploadAndContinue(this.imagePath, tempFilePath, false);
      })
      .catch((error) => {
        console.error("rotate full image failed", JSON.stringify(error));
        this.draw();
        this.setData({ isProcessing: false });
        wx.showToast({
          title: "旋转失败，请重试",
          icon: "none"
        });
      });
  },

  handleConfirm() {
    if (!this.canvas || !this.imageLayout) {
      wx.showToast({
        title: "裁剪画布未准备好",
        icon: "none"
      });
      return;
    }

    const rect = this.getCropRect();
    if (rect.width < 40 || rect.height < 40) {
      wx.showToast({
        title: "裁剪区域太小",
        icon: "none"
      });
      return;
    }

    this.setData({ isProcessing: true });
    this.drawCleanImage();
    this.canvasToTempFilePath(rect)
      .then((tempFilePath) => {
        this.draw();
        return this.uploadAndContinue(this.imagePath, tempFilePath, true);
      })
      .catch((error) => {
        console.error("crop image failed", JSON.stringify(error));
        this.draw();
        this.setData({ isProcessing: false });
        wx.showToast({
          title: "裁剪失败，可使用原图",
          icon: "none"
        });
      });
  },

  cleanFigureBackground(rect: { x: number; y: number; width: number; height: number }) {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }

    const dpr = this.dpr || 1;
    const x = Math.max(0, Math.round(rect.x * dpr));
    const y = Math.max(0, Math.round(rect.y * dpr));
    const canvasPixelWidth = this.canvas ? this.canvas.width : Math.round(this.canvasWidth * dpr);
    const canvasPixelHeight = this.canvas ? this.canvas.height : Math.round(this.canvasHeight * dpr);
    const width = Math.max(1, Math.min(canvasPixelWidth - x, Math.round(rect.width * dpr)));
    const height = Math.max(1, Math.min(canvasPixelHeight - y, Math.round(rect.height * dpr)));

    try {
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
    } catch (error) {
      console.warn("clean figure background skipped", JSON.stringify(error));
    }
  },

  getCropRect() {
    const xs = this.points.map((point) => point.x);
    const ys = this.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const width = Math.max(...xs) - x;
    const height = Math.max(...ys) - y;
    return { x, y, width, height };
  },

  setPointsFromRect(rect: { x: number; y: number; width: number; height: number }) {
    this.points = [
      { id: "lt", x: rect.x, y: rect.y },
      { id: "rt", x: rect.x + rect.width, y: rect.y },
      { id: "rb", x: rect.x + rect.width, y: rect.y + rect.height },
      { id: "lb", x: rect.x, y: rect.y + rect.height }
    ];
  },

  getFullImageRect() {
    const layout = this.imageLayout;
    if (!layout) {
      return {
        x: 0,
        y: 0,
        width: this.canvasWidth,
        height: this.canvasHeight
      };
    }
    return {
      x: layout.x,
      y: layout.y,
      width: layout.width,
      height: layout.height
    };
  },

  canvasToTempFilePath(rect: { x: number; y: number; width: number; height: number }): Promise<string> {
    return new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas: this.canvas || undefined,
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

  uploadAndContinue(originalPath: string, croppedPath: string, isCropped: boolean): Promise<void> {
    if (!originalPath) {
      wx.showToast({
        title: "图片路径无效",
        icon: "none"
      });
      return Promise.resolve();
    }

    this.setData({ isProcessing: true });
    return this.uploadImage(croppedPath)
      .then((fileId) => {
        if (this.cropMode === "figure") {
          if (this.questionId) {
            return this.updateQuestionFigure(fileId, croppedPath);
          }
          const draft = wx.getStorageSync(cropDraftKey) || {};
          wx.setStorageSync(cropDraftKey, {
            ...draft,
            figureImagePath: croppedPath,
            figureImageUrl: fileId
          });
          wx.navigateBack();
          return;
        }

        wx.setStorageSync(cropDraftKey, {
          originalPath,
          croppedPath,
          fileId,
          rotation: this.data.rotation,
          isCropped
        });
        wx.navigateTo({
          url: "/pages/intake/confirm/index"
        });
      })
      .catch((error) => {
        console.error("upload image failed", JSON.stringify(error));
        wx.showToast({
          title: "上传失败，请重试",
          icon: "none"
        });
      })
      .finally(() => {
        this.setData({ isProcessing: false });
      });
  },

  uploadImage(filePath: string): Promise<string> {
    if (!wx.cloud) {
      return Promise.resolve("");
    }
    const cloudPath = `questions/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
    return wx.cloud.uploadFile({
      cloudPath,
      filePath
    }).then((res) => res.fileID);
  },

  updateQuestionFigure(fileId: string, croppedPath: string): Promise<void> {
    return new Promise((resolve) => {
      wx.cloud.callFunction({
        name: "updateQuestionFigure",
        data: {
          questionId: this.questionId,
          figure_image_url: fileId
        },
        success: (res) => {
          const result = res.result || {};
          if (!result.ok) {
            const message = result.error && result.error.message ? result.error.message : "图形保存失败";
            wx.showToast({ title: message, icon: "none" });
            console.error("updateQuestionFigure failed", JSON.stringify(result));
            resolve();
            return;
          }

          const pages = getCurrentPages();
          const previousPage = pages && pages.length > 1 ? pages[pages.length - 2] : null;
          if (previousPage && typeof previousPage.handleFigureUpdated === "function") {
            previousPage.handleFigureUpdated({
              questionId: this.questionId,
              figureImageUrl: fileId,
              figureImagePath: croppedPath
            });
          }

          wx.showToast({ title: "图形已保存", icon: "success" });
          wx.navigateBack();
          resolve();
        },
        fail: (error) => {
          wx.showToast({ title: "图形保存失败", icon: "none" });
          console.error("updateQuestionFigure call failed", JSON.stringify(error));
          resolve();
        }
      });
    });
  }
});
