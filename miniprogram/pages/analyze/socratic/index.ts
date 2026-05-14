import type { SocraticSteps } from "../../../types/schema";
import { demoQuestion } from "../../../utils/mock";
import { requestSocraticSteps, socraticStepMeta } from "../../../services/socratic";
import { getLatestQuestion } from "../../../services/question";

Page({
  data: {
    questionId: "",
    ocrContent: demoQuestion.ocr_content,
    isLoading: false,
    unlockedCount: 0,
    steps: null as SocraticSteps | null,
    cards: socraticStepMeta.map((item) => ({
      ...item,
      content: "",
      unlocked: false
    })),
    buttonText: "揭晓知识点"
  },
  onLoad(query: Record<string, string>) {
    const latest = getLatestQuestion();
    this.setData({
      questionId: query.id || latest?._id || demoQuestion._id,
      ocrContent: latest?.ocr_content || demoQuestion.ocr_content
    });
  },
  async handleReveal() {
    const data = this.data as {
      questionId: string;
      ocrContent: string;
      steps: SocraticSteps | null;
      unlockedCount: number;
    };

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
        steps = await requestSocraticSteps(data.questionId, data.ocrContent);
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
