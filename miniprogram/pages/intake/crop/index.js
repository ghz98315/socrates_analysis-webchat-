Page({
  data: {
    isProcessing: false,
    imagePath: ""
  },

  imagePath: "",

  onLoad(query) {
    this.imagePath = decodeURIComponent((query && query.path) || "");
    if (!this.imagePath) {
      wx.showToast({
        title: "图片路径无效",
        icon: "none"
      });
      wx.navigateBack();
    }
    this.setData({
      imagePath: this.imagePath
    });
  },

  handleImageError() {
    wx.showToast({
      title: "图片加载失败",
      icon: "none"
    });
  },

  handleTouchStart() {},

  handleTouchMove() {},

  handleTouchEnd() {},

  handleReset() {
    wx.showToast({
      title: "当前使用原图识别",
      icon: "none"
    });
  },

  handleRetake() {
    wx.navigateBack();
  },

  handleConfirm() {
    if (!this.imagePath) {
      wx.showToast({
        title: "图片路径无效",
        icon: "none"
      });
      return;
    }

    this.setData({ isProcessing: true });
    this.uploadImage(this.imagePath)
      .then((fileId) => {
        wx.setStorageSync("intake.cropDraft", {
          originalPath: this.imagePath,
          croppedPath: this.imagePath,
          fileId
        });
        wx.navigateTo({
          url: "/pages/intake/confirm/index"
        });
      })
      .catch(() => {
        wx.showToast({
          title: "上传失败，请重试",
          icon: "none"
        });
      })
      .finally(() => {
        this.setData({ isProcessing: false });
      });
  },

  uploadImage(filePath) {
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
