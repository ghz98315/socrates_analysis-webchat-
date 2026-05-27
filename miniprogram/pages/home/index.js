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
    todayQuestions: []
  },

  async onLoad() {
    this.refreshReviewOverview();
    this.tryLogin();
  },

  onShow() {
    this.refreshReviewOverview();
  },

  refreshReviewOverview() {
    const latest = wx.getStorageSync("question.latest");
    const logs = wx.getStorageSync("review.logs") || [];
    const pendingLogs = logs.filter((log) => log && log.status === "pending");
    const todayQuestions = latest && pendingLogs.some((log) => log.question_id === latest._id)
      ? [latest]
      : [];
    const reviewSteps = [1, 3, 7, 15];
    const reviewStats = reviewSteps.map((step) => {
      const stepLogs = logs.filter((log) => log && log.ebbinghaus_step === step);
      const done = stepLogs.filter((log) => log.status === "passed").length;
      const total = stepLogs.length;
      return {
        step,
        done,
        total,
        percent: total ? Math.round((done / total) * 100) : 0
      };
    });
    this.setData({
      todayCount: pendingLogs.length || this.data.todayCount,
      reviewStats: logs.length ? reviewStats : this.data.reviewStats,
      todayQuestions
    });
  },

  tryLogin() {
    const app = getApp();
    if (app.globalData && app.globalData.user) {
      this.setData({
        creditBalance: app.globalData.user.credit_balance || 50
      });
      return;
    }

    if (app.globalData && app.globalData.loginReady) {
      app.globalData.loginReady.then((user) => {
        if (user) {
          this.setData({
            creditBalance: user.credit_balance || 50
          });
        }
      });
    }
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

  handleReview(event) {
    const questionId = event && event.currentTarget && event.currentTarget.dataset
      ? event.currentTarget.dataset.id
      : "";
    const logs = wx.getStorageSync("review.logs") || [];
    const today = new Date().toISOString().slice(0, 10);
    const matched = logs
      .filter((log) => log && log.status === "pending" && (!questionId || log.question_id === questionId))
      .sort((a, b) => String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || "")));
    const dueLog = matched.find((log) => String(log.scheduled_date || "") <= today) || matched[0];
    if (!dueLog) {
      wx.showToast({ title: "暂无真实复习记录", icon: "none" });
      return;
    }
    wx.setStorageSync("review.current", dueLog);
    wx.navigateTo({
      url: "/pages/feynman/stage/index"
    });
  }
});
