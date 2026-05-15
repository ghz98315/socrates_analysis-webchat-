const stepMeta = [
  { key: "knowledge_point", title: "知识点探测", buttonText: "揭晓突破口" },
  { key: "breakthrough", title: "突破口密码", buttonText: "揭晓避坑指南" },
  { key: "pitfall", title: "避坑指南", buttonText: "进入防呆诊断" }
];

Page({
  data: {
    questionId: "",
    ocrContent: "",
    isLoading: false,
    unlockedCount: 0,
    steps: null,
    cards: stepMeta.map((item) => ({
      ...item,
      content: "",
      unlocked: false
    })),
    buttonText: "揭晓知识点"
  },

  onLoad(query) {
    const latest = wx.getStorageSync("question.latest") || null;
    const questionId = (query && query.id) || (latest && latest._id) || "";
    const ocrContent = (latest && latest.ocr_content) || "";
    if (!questionId || !ocrContent) {
      wx.showToast({ title: "请先录入真实错题", icon: "none" });
      this.setData({ buttonText: "返回录入" });
      return;
    }
    this.setData({
      questionId,
      ocrContent
    });
  },

  handleReveal() {
    if (this.data.isLoading) {
      return;
    }

    if (!this.data.questionId || !this.data.ocrContent) {
      wx.navigateTo({ url: "/pages/intake/confirm/index" });
      return;
    }

    if (this.data.unlockedCount >= stepMeta.length) {
      wx.navigateTo({
        url: `/pages/analyze/diagnosis/index?id=${encodeURIComponent(this.data.questionId)}`
      });
      return;
    }

    if (this.data.steps) {
      this.revealNext(this.data.steps);
      return;
    }

    this.setData({ isLoading: true });
    wx.cloud.callFunction({
      name: "aiSocratic",
      data: {
        questionId: this.data.questionId,
        ocrContent: this.data.ocrContent
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok || !result.data) {
          const message = result.error && result.error.message ? result.error.message : "提示生成失败";
          wx.showToast({
            title: message,
            icon: "none"
          });
          console.error("aiSocratic failed", JSON.stringify(result));
          return;
        }
        this.setData({ steps: result.data });
        this.revealNext(result.data);
      },
      fail: (error) => {
        wx.showToast({
          title: "提示生成失败",
          icon: "none"
        });
        console.error("aiSocratic call failed", JSON.stringify(error));
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  revealNext(steps) {
    const unlockedCount = Number(this.data.unlockedCount || 0) + 1;
    const cards = stepMeta.map((meta, index) => ({
      ...meta,
      content: this.normalizeStepContent(steps[meta.key], meta.key),
      unlocked: index < unlockedCount
    }));
    const buttonTextList = ["揭晓突破口", "揭晓避坑指南", "进入防呆诊断"];
    this.setData({
      unlockedCount,
      cards,
      buttonText: buttonTextList[unlockedCount - 1] || "进入防呆诊断"
    });
  },

  normalizeStepContent(content, key) {
    const value = String(content || "").trim();
    if (value) {
      return value;
    }
    const fallback = {
      knowledge_point: "先判断这道题考查的核心概念和数量关系。",
      breakthrough: "把题干条件逐条转成式子，再看要求的目标量。",
      pitfall: "不要急着代数计算，先检查角度、单位和近似值。"
    };
    return fallback[key] || "";
  }
});
