const questionTypeOptions = [
  { label: "选择题", value: 1 },
  { label: "填空题", value: 2 },
  { label: "解答题", value: 3 }
];

Page({
  data: {
    isRecognizing: false,
    isSaving: false,
    draft: {
      originalPath: "",
      croppedPath: "",
      fileId: ""
    },
    ocrResult: null,
    ocrContent: "",
    questionType: 3,
    questionTypeOptions
  },

  onLoad() {
    const draft = wx.getStorageSync("intake.cropDraft");
    if (!draft || !draft.croppedPath) {
      wx.showToast({
        title: "请先选择图片",
        icon: "none"
      });
      wx.navigateBack();
      return;
    }
    this.setData({ draft });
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

  handleNext() {
    if (this.data.ocrResult) {
      wx.showToast({
        title: "先验证识别结果",
        icon: "none"
      });
      return;
    }

    const fileId = this.data.draft.fileId;
    if (!fileId) {
      wx.showToast({
        title: "图片未上传",
        icon: "none"
      });
      return;
    }

    this.setData({ isRecognizing: true });
    wx.cloud.callFunction({
      name: "ocrQuestion",
      data: {
        fileId,
        subject: "math"
      },
      success: (res) => {
        const result = res.result || {};
        if (result.ok && result.data) {
          this.setData({
            ocrResult: result.data,
            ocrContent: result.data.ocr_content,
            questionType: result.data.question_type || 3
          });
          return;
        }
        const message = result.error && result.error.message ? result.error.message : "识别失败";
        wx.showToast({
          title: message,
          icon: "none"
        });
        console.error("ocrQuestion failed", JSON.stringify(result));
      },
      fail: (error) => {
        wx.showToast({
          title: "识别失败",
          icon: "none"
        });
        console.error("ocrQuestion call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isRecognizing: false });
      }
    });
  },

  handleOcrInput(event) {
    this.setData({
      ocrContent: event.detail.value
    });
  },

  handleTypeChange(event) {
    this.setData({
      questionType: Number(event.currentTarget.dataset.value)
    });
  }
});
