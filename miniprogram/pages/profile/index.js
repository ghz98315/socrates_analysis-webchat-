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
    wx.cloud.callFunction({
      name: "login",
      success: (res) => {
        const result = res.result || {};
        if (result.ok && result.data && result.data.user) {
          this.setData({
            creditBalance: result.data.user.credit_balance || 0
          });
          return;
        }
        console.error("profile login failed", JSON.stringify(result));
      },
      fail: (error) => {
        console.error("profile login call failed", JSON.stringify(error));
      }
    });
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
  }
});
