import type { Question, QuestionType } from "../../../types/schema";
import { getPrintCart } from "../../../services/question";
import { buildPrintPreview, generatePdf } from "../../../services/print";

const groupMeta: Array<{ type: QuestionType; title: string }> = [
  { type: 1, title: "选择题" },
  { type: 2, title: "填空题" },
  { type: 3, title: "解答题" }
];

Page({
  data: {
    questionIds: [] as string[],
    groups: groupMeta.map((item) => ({ ...item, questions: [] as Question[] })),
    isGeneratingBlank: false,
    isGeneratingAnswer: false
  },
  async onLoad() {
    const cart = getPrintCart();
    const questionIds = cart.map((question) => question._id);
    this.setData({ questionIds });
    const sortedQuestions = await buildPrintPreview(questionIds);
    this.renderGroups(sortedQuestions);
  },
  renderGroups(questions: Question[]) {
    this.setData({
      groups: groupMeta.map((item) => ({
        ...item,
        questions: questions.filter((question) => question.question_type === item.type)
      }))
    });
  },
  async handleGenerateBlank() {
    await this.generate("blank");
  },
  async handleGenerateAnswer() {
    await this.generate("answer");
  },
  async generate(kind: "blank" | "answer") {
    const questionIds = this.data.questionIds as string[];
    if (questionIds.length === 0) {
      wx.showToast({ title: "组卷篮为空", icon: "none" });
      return;
    }

    this.setData(kind === "blank" ? { isGeneratingBlank: true } : { isGeneratingAnswer: true });
    try {
      const result = await generatePdf(questionIds, kind);
      wx.showModal({
        title: "PDF 已生成",
        content: result.fileId,
        showCancel: false
      });
    } catch (error) {
      wx.showToast({ title: "PDF 生成失败", icon: "none" });
    } finally {
      this.setData(kind === "blank" ? { isGeneratingBlank: false } : { isGeneratingAnswer: false });
    }
  }
});
