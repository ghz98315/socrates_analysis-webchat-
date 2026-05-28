import type { SocraticSteps } from "../../../types/schema";
import { requestSocraticSteps, socraticStepMeta } from "../../../services/socratic";
import { getLatestQuestion } from "../../../services/question";

Page({
  data: {
    questionId: "",
    ocrContent: "",
    subQuestions: [],
    options: [],
    isLoading: false,
    unlockedCount: 0,
    steps: null as SocraticSteps | null,
    cards: socraticStepMeta.map((item) => ({
      ...item,
      content: "",
      unlocked: false
    })),
    buttonText: "揭晓考点定位"
  },
  onLoad(query: Record<string, string>) {
    const latest = getLatestQuestion();
    const questionId = query.id || latest?._id || "";
    const ocrContent = latest?.ocr_content || "";
    const subQuestions = latest?.sub_questions || [];
    const options = latest?.options || [];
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
  async handleReveal() {
    const data = this.data as {
      questionId: string;
      ocrContent: string;
      subQuestions: [];
      options: [];
      steps: SocraticSteps | null;
      unlockedCount: number;
    };

    if (!data.questionId || !data.ocrContent) {
      wx.navigateTo({ url: "/pages/intake/confirm/index" });
      return;
    }

    if (data.unlockedCount >= socraticStepMeta.length) {
      wx.navigateTo({
        url: `/pages/analyze/diagnosis/index?id=${encodeURIComponent(data.questionId)}`
      });
      return;
    }

    let steps = data.steps;
    if (!steps) {
      this.setData({ isLoading: true });
      try {
        steps = await requestSocraticSteps(data.questionId, data.ocrContent, data.subQuestions || [], data.options || []);
        wx.setStorageSync("ai.steps.latest", steps);
        this.setData({ steps });
      } catch (error) {
        wx.showToast({
          title: "提示生成失败",
          icon: "none"
        });
        this.setData({ isLoading: false });
        return;
      }
      this.setData({ isLoading: false });
    }

    this.revealNext(steps);
  },
  revealNext(steps: SocraticSteps) {
    const unlockedCount = Number(this.data.unlockedCount || 0) + 1;
    const cards = socraticStepMeta.map((meta, index) => ({
      ...meta,
      content: steps[meta.key],
      unlocked: index < unlockedCount
    }));
    const nextMeta = socraticStepMeta[unlockedCount];
    this.setData({
      unlockedCount,
      cards,
      buttonText: nextMeta ? nextMeta.buttonText : "进入防呆诊断"
    });
  }
});
