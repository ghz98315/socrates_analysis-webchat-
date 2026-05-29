Page({
  data: {
    creditBalance: 50,
    questionCount: 0,
    passedCount: 0,
    isLoading: false
  },

  onLoad() {
    this.loadProfile();
  },

  onShow() {
    this.loadProfile();
  },

  loadProfile() {
    if (!wx.cloud) {
      wx.showToast({ title: "云环境未初始化", icon: "none" });
      return;
    }

    this.setData({ isLoading: true });
    this.loadUser();
    this.loadQuestionStats();
  },

  loadUser() {
    const app = getApp();
    if (app.globalData && app.globalData.user) {
      this.setData({
        creditBalance: app.globalData.user.credit_balance || 0
      });
      return;
    }

    if (app.globalData && app.globalData.loginReady) {
      app.globalData.loginReady.then((user) => {
        if (user) {
          this.setData({
            creditBalance: user.credit_balance || 0
          });
        }
      });
    }
  },

  loadQuestionStats() {
    wx.cloud.callFunction({
      name: "listQuestions",
      data: {
        status: "all",
        question_type: "all",
        keyword: ""
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !Array.isArray(result.data.questions)) {
          console.error("profile listQuestions failed", JSON.stringify(result));
          return;
        }

        const questions = result.data.questions;
        this.setData({
          questionCount: questions.length,
          passedCount: questions.filter((question) => Number(question.status) === 2).length
        });
      },
      fail: (error) => {
        console.error("profile listQuestions call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  handleHelp() {
    wx.navigateTo({
      url: "/pages/help/index"
    });
  },

  handleProductIntro() {
    wx.navigateTo({
      url: "/pages/product_intro/index"
    });
  },

  handleFeedback() {
    wx.navigateTo({
      url: "/pages/feedback/index?source=settings"
    });
  }
});
