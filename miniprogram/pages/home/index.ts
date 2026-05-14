import { demoQuestions } from "../../utils/mock";
import { login } from "../../services/user";
import { getNextPendingReviewLog, getReviewOverview, saveCurrentReviewLog } from "../../services/review";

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
    todayQuestions: demoQuestions.slice(0, 1)
  },
  async onLoad() {
    const user = await login();
    const overview = getReviewOverview();
    this.setData({
      creditBalance: user.credit_balance,
      todayCount: overview.todayCount,
      reviewStats: overview.reviewStats,
      todayQuestions: overview.todayQuestions
    });
  },
  handleIntake() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["camera", "album"],
      success: (res) => {
        const file = res.tempFiles[0];
        if (!file?.tempFilePath) {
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
    const log = getNextPendingReviewLog();
    if (log) {
      saveCurrentReviewLog(log);
    }
    wx.navigateTo({
      url: "/pages/feynman/stage/index"
    });
  }
});
