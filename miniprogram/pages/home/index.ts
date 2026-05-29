import { login } from "../../services/user";
import { getNextPendingReviewLog, getReviewOverview, listReviewLogs, saveCurrentReviewLog, saveLocalReviewLogs } from "../../services/review";
import { listQuestions, saveLocalQuestions } from "../../services/question";

Page({
  data: {
    todayCount: 0,
    creditBalance: 50,
    reviewStats: [
      { step: 1, done: 0, total: 0, percent: 0 },
      { step: 3, done: 0, total: 0, percent: 0 },
      { step: 7, done: 0, total: 0, percent: 0 },
      { step: 15, done: 0, total: 0, percent: 0 }
    ],
    todayQuestions: []
  },
  async onLoad() {
    const user = await login();
    this.setData({
      creditBalance: user.credit_balance
    });
    this.refreshReviewOverview();
  },
  onShow() {
    this.refreshReviewOverview();
  },
  async refreshReviewOverview() {
    const overview = getReviewOverview();
    this.setData({
      todayCount: overview.todayCount,
      reviewStats: overview.reviewStats,
      todayQuestions: overview.todayQuestions
    });
    try {
      const [questions, logs] = await Promise.all([
        listQuestions({ status: "all", question_type: "all", keyword: "" }),
        listReviewLogs({ status: "all" })
      ]);
      saveLocalQuestions(questions);
      saveLocalReviewLogs(logs);
      const nextOverview = getReviewOverview();
      this.setData({
        todayCount: nextOverview.todayCount,
        reviewStats: nextOverview.reviewStats,
        todayQuestions: nextOverview.todayQuestions
      });
    } catch (error) {
      console.error("refreshReviewOverview failed", error);
    }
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
  handleHelp() {
    wx.navigateTo({
      url: "/pages/help/index"
    });
  },
  handleFeedback() {
    wx.navigateTo({
      url: "/pages/feedback/index?source=home_reward"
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
