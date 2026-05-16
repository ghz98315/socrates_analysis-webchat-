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

Page({
  data: {
    isProcessing: false,
    imagePath: "",
    rotation: 0
  },

  imagePath: "",
  canvas: null as WechatMiniprogram.Canvas | null,
  ctx: null as WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D | null,
  image: null as WechatMiniprogram.CanvasImage | null,
  canvasWidth: 0,
  canvasHeight: 0,
  canvasRect: null as { left: number; top: number } | null,
  imageLayout: null as ImageLayout | null,
  points: [] as CropPoint[],
  activePointId: "" as CropPoint["id"] | "",

  onLoad(query: Record<string, string>) {
    this.imagePath = decodeURIComponent(query.path || "");
    if (!this.imagePath) {
      wx.showToast({
        title: "图片路径无效",
        icon: "none"
      });
      wx.navigateBack();
      return;
    }

    this.setData({ imagePath: this.imagePath });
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
    this.points = [
      { id: "lt", x: layout.x + inset, y: layout.y + inset },
      { id: "rt", x: layout.x + layout.width - inset, y: layout.y + inset },
      { id: "rb", x: layout.x + layout.width - inset, y: layout.y + layout.height - inset },
      { id: "lb", x: layout.x + inset, y: layout.y + layout.height - inset }
    ];
    this.draw();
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

    ctx.save();
    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    ctx.closePath();
    ctx.clip();
    this.drawRotatedImage(ctx, this.image, this.imageLayout);
    ctx.restore();

    ctx.beginPath();
    points.forEach((point, index) => {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#E3F9E5";
    ctx.stroke();

    points.forEach((point) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#E3F9E5";
      ctx.fill();
      ctx.lineWidth = 2;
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
    const point = this.findNearestPoint(position.x, position.y);
    this.activePointId = point?.id || "";
  },

  handleTouchMove(event: WechatMiniprogram.TouchEvent) {
    if (!this.activePointId || !this.imageLayout) {
      return;
    }

    const touch = event.touches[0];
    if (!touch) {
      return;
    }

    const position = this.getTouchPosition(touch);
    const layout = this.imageLayout;
    const x = Math.max(layout.x, Math.min(layout.x + layout.width, position.x));
    const y = Math.max(layout.y, Math.min(layout.y + layout.height, position.y));

    this.points = this.points.map((point) => (
      point.id === this.activePointId ? { ...point, x, y } : point
    ));
    this.draw();
  },

  handleTouchEnd() {
    this.activePointId = "";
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

  findNearestPoint(x: number, y: number): CropPoint | null {
    let nearest: CropPoint | null = null;
    let distance = Number.MAX_SAFE_INTEGER;
    this.points.forEach((point) => {
      const current = Math.hypot(point.x - x, point.y - y);
      if (current < distance) {
        nearest = point;
        distance = current;
      }
    });
    return distance <= hitRadius ? nearest : null;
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

  getCropRect() {
    const xs = this.points.map((point) => point.x);
    const ys = this.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const width = Math.max(...xs) - x;
    const height = Math.max(...ys) - y;
    return { x, y, width, height };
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
        wx.setStorageSync("intake.cropDraft", {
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
  }
});
