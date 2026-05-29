const questionListKey = "question.list";
const reviewLogsKey = "review.logs";
const latestQuestionKey = "question.latest";
const reviewSteps = [1, 3, 7, 15];

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function uniqueQuestions(questions) {
  const map = new Map();
  questions.forEach((question) => {
    if (question && question._id && !map.has(question._id)) {
      map.set(question._id, question);
    }
  });
  return Array.from(map.values());
}

function getLocalQuestions() {
  const list = wx.getStorageSync(questionListKey) || [];
  const latest = wx.getStorageSync(latestQuestionKey);
  return uniqueQuestions([latest, ...list].filter(Boolean));
}

function toQuestionMap(questions) {
  return questions.reduce((memo, question) => {
    if (question && question._id) {
      memo[question._id] = question;
    }
    return memo;
  }, {});
}

Page({
  data: {
    todayCount: 0,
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
    this.renderReviewOverview();
    this.refreshQuestionCache();
    this.refreshReviewLogCache();
  },

  renderReviewOverview() {
    const today = formatDate(new Date());
    const logs = wx.getStorageSync(reviewLogsKey) || [];
    const questionMap = toQuestionMap(getLocalQuestions());
    const pendingDueLogs = logs
      .filter((log) => log && log.status === "pending" && String(log.scheduled_date || "") <= today)
      .sort((a, b) => String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || "")));
    const seenQuestionIds = new Set();
    const todayQuestions = pendingDueLogs
      .map((log) => {
        const question = questionMap[log.question_id];
        if (!question || seenQuestionIds.has(question._id)) {
          return null;
        }
        seenQuestionIds.add(question._id);
        return question;
      })
      .filter(Boolean);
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
      todayCount: pendingDueLogs.length,
      reviewStats: logs.length ? reviewStats : this.data.reviewStats,
      todayQuestions
    });
  },

  refreshQuestionCache() {
    if (!wx.cloud) {
      return;
    }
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
          return;
        }
        wx.setStorageSync(questionListKey, result.data.questions);
        this.renderReviewOverview();
      },
      fail: (error) => {
        console.error("home listQuestions call failed", JSON.stringify(error));
      }
    });
  },

  refreshReviewLogCache() {
    if (!wx.cloud) {
      return;
    }
    wx.cloud.callFunction({
      name: "listReviewLogs",
      data: {
        status: "all"
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data || !Array.isArray(result.data.logs)) {
          return;
        }
        wx.setStorageSync(reviewLogsKey, result.data.logs);
        this.renderReviewOverview();
      },
      fail: (error) => {
        console.error("home listReviewLogs call failed", JSON.stringify(error));
      }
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
