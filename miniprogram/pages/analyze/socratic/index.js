const stepMeta = [
  { key: "knowledge_point", title: "考点定位", label: "01", buttonText: "揭晓切入点" },
  { key: "breakthrough", title: "第一步切入", label: "02", buttonText: "揭晓防错点" },
  { key: "pitfall", title: "防错检查", label: "03", buttonText: "进入防呆诊断" }
];

Page({
  data: {
    questionId: "",
    ocrContent: "",
    subQuestions: [],
    options: [],
    isLoading: false,
    unlockedCount: 0,
    steps: null,
    cards: stepMeta.map((item) => ({
      ...item,
      content: "",
      unlocked: false
    })),
    buttonText: "揭晓考点定位"
  },

  onLoad(query) {
    const latest = wx.getStorageSync("question.latest") || null;
    const questionId = (query && query.id) || (latest && latest._id) || "";
    const ocrContent = (latest && latest.ocr_content) || "";
    const subQuestions = (latest && latest.sub_questions) || [];
    const options = (latest && latest.options) || [];
    if (!questionId || !ocrContent) {
      wx.showToast({ title: "请先录入真实错题", icon: "none" });
      this.setData({ buttonText: "返回录入" });
      return;
    }
    this.setData({
      questionId,
      ocrContent,
      subQuestions,
      options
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
        ocrContent: this.data.ocrContent,
        subQuestions: this.data.subQuestions || [],
        options: this.data.options || []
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
        wx.setStorageSync("ai.steps.latest", result.data);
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
    const buttonTextList = ["揭晓第一步", "揭晓防错检查", "进入防呆诊断"];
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
      breakthrough: "把题干条件逐条转成式子、图形标注或已知清单。",
      pitfall: "动笔前先检查定义域、端点、单位、角度或近似条件。"
    };
    return fallback[key] || "";
  }
});
