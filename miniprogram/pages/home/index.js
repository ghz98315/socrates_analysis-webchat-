Page({
  data: {
    todayCount: 1,
    creditBalance: 50,
    reviewStats: [
      { step: 1, done: 0, total: 1, percent: 0 },
      { step: 3, done: 0, total: 0, percent: 0 },
      { step: 7, done: 0, total: 0, percent: 0 },
      { step: 15, done: 0, total: 0, percent: 0 }
    ],
    todayQuestions: [
      {
        _id: "demo-question",
        ocr_content: "已知函数 f(x)=ax^2+bx+c 的图像经过两点，求参数范围。",
        anti_mistake_action: "先圈出条件，再判断对应的数学模型。"
      }
    ]
  },

  async onLoad() {
    this.tryLogin();
  },

  tryLogin() {
    if (!wx.cloud) {
      return;
    }
    wx.cloud.callFunction({
      name: "login",
      success: (res) => {
        const result = res.result || {};
        if (result.ok && result.data && result.data.user) {
          this.setData({
            creditBalance: result.data.user.credit_balance || 50
          });
        }
      }
    });
  },

  handleIntake() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["camera", "album"],
      success: (res) => {
        const file = res.tempFiles[0];
        if (!file || !file.tempFilePath) {
          wx.showToast({
            title: "未选择图片",
            icon: "none"
          });
          return;
        }
        wx.navigateTo({
          url: `/pages/intake/crop/index?path=${encodeURIComponent(file.tempFilePath)}`
        });
      },
      fail: () => {
        wx.showToast({
          title: "已取消录入",
          icon: "none"
        });
      }
    });
  },

  handleReview() {
    wx.navigateTo({
      url: "/pages/feynman/stage/index"
    });
  }
});
