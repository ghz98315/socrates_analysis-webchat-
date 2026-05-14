import type { CropPoint } from "../../../types/intake";
import { createCropDraft } from "../../../services/intake";

interface ImageLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
}

const canvasWidth = 347;
const canvasHeight = 450;
const hitRadius = 28;

Page({
  data: {
    isProcessing: false
  },
  imagePath: "",
  canvas: null as WechatMiniprogram.Canvas | null,
  ctx: null as WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D | null,
  image: null as WechatMiniprogram.CanvasImage | null,
  imageLayout: null as ImageLayout | null,
  canvasRect: null as { left: number; top: number } | null,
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
    this.initCanvas();
  },

  initCanvas() {
    wx.createSelectorQuery()
      .select("#cropCanvas")
      .fields({ node: true, size: true, rect: true })
      .exec((res) => {
        const canvas = res[0]?.node as WechatMiniprogram.Canvas;
        if (!canvas) {
          wx.showToast({
            title: "裁剪画布初始化失败",
            icon: "none"
          });
          return;
        }
        this.canvasRect = {
          left: res[0].left || 0,
          top: res[0].top || 0
        };
        const dpr = wx.getSystemInfoSync().pixelRatio;
        canvas.width = canvasWidth * dpr;
        canvas.height = canvasHeight * dpr;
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
      const scale = Math.min(canvasWidth / image.width, canvasHeight / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const x = (canvasWidth - width) / 2;
      const y = (canvasHeight - height) / 2;
      this.image = image;
      this.imageLayout = {
        x,
        y,
        width,
        height,
        naturalWidth: image.width,
        naturalHeight: image.height
      };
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

  resetPoints() {
    const layout = this.imageLayout;
    if (!layout) {
      return;
    }
    const inset = 18;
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

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.drawImage(image, layout.x, layout.y, layout.width, layout.height);

    ctx.fillStyle = "rgba(16, 20, 24, 0.45)";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    this.drawCropPolygon(ctx);
  },

  drawCropPolygon(ctx: WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D) {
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
    ctx.drawImage(this.image, this.imageLayout.x, this.imageLayout.y, this.imageLayout.width, this.imageLayout.height);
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
    this.points = this.points.map((point) => (point.id === this.activePointId ? { ...point, x, y } : point));
    this.draw();
  },

  handleTouchEnd() {
    this.activePointId = "";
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

  handleReset() {
    this.resetPoints();
  },

  async handleConfirm() {
    if (!this.canvas || !this.imageLayout) {
      return;
    }

    this.setData({ isProcessing: true });
    try {
      const rect = this.getCropRect();
      const tempFilePath = await this.canvasToTempFilePath(rect);
      await createCropDraft(this.imagePath, tempFilePath);
      wx.navigateTo({
        url: "/pages/intake/confirm/index"
      });
    } catch (error) {
      wx.showToast({
        title: "裁剪失败，请重试",
        icon: "none"
      });
    } finally {
      this.setData({ isProcessing: false });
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
        success: (res) => resolve(res.tempFilePath),
        fail: reject
      });
    });
  }
});
