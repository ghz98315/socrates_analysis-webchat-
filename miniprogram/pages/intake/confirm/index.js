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
      this.showMistakeTypeDialog();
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
  },

  showMistakeTypeDialog() {
    wx.showActionSheet({
      itemList: ["粗心失误，直接归档", "真不会，进入拆解"],
      success: (res) => {
        const status = res.tapIndex === 0 ? 0 : 1;
        this.saveQuestion(status);
      }
    });
  },

  saveQuestion(status) {
    const content = String(this.data.ocrContent || "").trim();
    if (!content) {
      wx.showToast({
        title: "请先确认题干文本",
        icon: "none"
      });
      return;
    }

    this.setData({ isSaving: true });
    wx.cloud.callFunction({
      name: "uploadQuestion",
      data: {
        image_url: this.data.draft.fileId,
        ocr_content: content,
        question_type: this.data.questionType,
        subject: "math",
        status
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !result.data.question) {
          const message = result.error && result.error.message ? result.error.message : "保存失败";
          wx.showToast({
            title: message,
            icon: "none"
          });
          console.error("uploadQuestion failed", JSON.stringify(result));
          return;
        }

        const question = result.data.question;
        wx.setStorageSync("question.latest", question);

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
      },
      fail: (error) => {
        wx.showToast({
          title: "保存失败",
          icon: "none"
        });
        console.error("uploadQuestion call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isSaving: false });
      }
    });
  }
});
