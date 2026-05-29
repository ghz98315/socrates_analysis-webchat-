const submittedKey = "feedback.invite.submitted";

const typeOptions = [
  { label: "识别不准", value: "recognition" },
  { label: "裁剪不好用", value: "crop" },
  { label: "AI 提示问题", value: "ai_hint" },
  { label: "试卷生成问题", value: "pdf" },
  { label: "体验建议", value: "experience" },
  { label: "其他", value: "other" }
];

Page({
  data: {
    typeOptions,
    type: "experience",
    content: "",
    contact: "",
    source: "settings",
    isSubmitting: false
  },

  onLoad(query) {
    this.setData({
      source: String((query && query.source) || "settings")
    });
  },

  handleTypeChange(event) {
    const type = String(event.currentTarget.dataset.value || "");
    if (type) {
      this.setData({ type });
    }
  },

  handleContentInput(event) {
    this.setData({
      content: String(event.detail.value || "")
    });
  },

  handleContactInput(event) {
    this.setData({
      contact: String(event.detail.value || "")
    });
  },

  handleSubmit() {
    const content = String(this.data.content || "").trim();
    if (content.length < 5) {
      wx.showToast({ title: "请至少写 5 个字", icon: "none" });
      return;
    }

    if (this.data.isSubmitting) {
      return;
    }

    this.setData({ isSubmitting: true });
    wx.cloud.callFunction({
      name: "submitFeedback",
      data: {
        type: this.data.type,
        content,
        contact: String(this.data.contact || "").trim(),
        source: this.data.source,
        context: this.buildContext()
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok) {
          const message = result.error && result.error.message ? result.error.message : "提交失败";
          if (result.error && result.error.code === "INVALID_FEEDBACK") {
            wx.showModal({
              title: "建议不够具体",
              content: message,
              showCancel: false
            });
            return;
          }
          wx.showToast({ title: message, icon: "none" });
          console.error("submitFeedback failed", JSON.stringify(result));
          return;
        }

        wx.setStorageSync(submittedKey, true);
        this.applyReward(result.data || {});
      },
      fail: (error) => {
        wx.showToast({ title: "提交失败", icon: "none" });
        console.error("submitFeedback call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isSubmitting: false });
      }
    });
  },

  applyReward(result) {
    const app = getApp();
    const rewardGranted = Boolean(result && result.rewardGranted);
    const rewardAmount = Number(result && result.rewardAmount) || 0;
    const newCreditBalance = Number(result && result.newCreditBalance);

    if (rewardGranted && app.globalData && app.globalData.user) {
      app.globalData.user.credit_balance = Number.isFinite(newCreditBalance)
        ? newCreditBalance
        : Number(app.globalData.user.credit_balance || 0) + rewardAmount;
      wx.setStorageSync("user.current", app.globalData.user);
    }

    if (rewardGranted && rewardAmount > 0) {
      wx.showModal({
        title: "已收到反馈",
        content: `感谢建议，已额外奖励 ${rewardAmount} 次 AI 额度。`,
        showCancel: false,
        success: () => {
          this.leavePage();
        }
      });
      return;
    }

    wx.showToast({ title: "已收到反馈", icon: "success" });
    setTimeout(() => {
      this.leavePage();
    }, 800);
  },

  buildContext() {
    const pages = getCurrentPages();
    const current = pages[pages.length - 1];
    const latest = wx.getStorageSync("question.latest") || {};
    const systemInfo = typeof wx.getSystemInfoSync === "function" ? wx.getSystemInfoSync() : {};
    return {
      route: current ? current.route : "",
      latestQuestionId: latest._id || "",
      system: systemInfo.system || "",
      model: systemInfo.model || "",
      platform: systemInfo.platform || "",
      version: systemInfo.version || "",
      SDKVersion: systemInfo.SDKVersion || ""
    };
  },

  leavePage() {
    if (this.data.source === "diagnosis_complete") {
      wx.switchTab({ url: "/pages/home/index" });
      return;
    }

    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.switchTab({ url: "/pages/profile/index" });
  }
});
