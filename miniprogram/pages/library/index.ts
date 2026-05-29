import type { ListQuestionsPayload, Question, QuestionType } from "../../types/schema";
import { getPrintCart, listQuestions, savePrintCart } from "../../services/question";
import { typeLabel } from "../../utils/mock";

type QuestionView = Question & { typeLabel: string; hasFigureImage: boolean };
const questionListKey = "question.list";

function toView(question: Question): QuestionView {
  return {
    ...question,
    typeLabel: typeLabel(question.question_type),
    hasFigureImage: Boolean(question.figure_image_url)
  };
}

function toCartMap(questions: Question[]): Record<string, boolean> {
  return questions.reduce<Record<string, boolean>>((memo, question) => {
    memo[question._id] = true;
    return memo;
  }, {});
}

Page({
  data: {
    keyword: "",
    statusFilter: 1 as 1 | 2 | "all",
    typeFilter: "all" as QuestionType | "all",
    questions: [] as QuestionView[],
    cart: [] as Question[],
    cartMap: {} as Record<string, boolean>,
    cartCount: 0
  },
  onLoad() {
    const cart = getPrintCart();
    this.setData({
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
    this.loadQuestions();
  },
  async loadQuestions() {
    const payload: ListQuestionsPayload = {
      keyword: String(this.data.keyword || ""),
      status: this.data.statusFilter,
      question_type: this.data.typeFilter
    };
    const questions = await listQuestions(payload);
    wx.setStorageSync(questionListKey, questions);
    this.setData({
      questions: questions.map(toView)
    });
  },
  handleKeywordInput(event: WechatMiniprogram.Input) {
    this.setData({ keyword: event.detail.value });
    this.loadQuestions();
  },
  handleFilter(event: WechatMiniprogram.BaseEvent) {
    const kind = String(event.currentTarget.dataset.kind || "");
    const value = Number(event.currentTarget.dataset.value);
    if (kind === "status") {
      this.setData({
        statusFilter: this.data.statusFilter === value ? "all" : (value as 1 | 2)
      });
    }
    if (kind === "type") {
      this.setData({
        typeFilter: this.data.typeFilter === value ? "all" : (value as QuestionType)
      });
    }
    this.loadQuestions();
  },
  handleToggleCart(event: WechatMiniprogram.BaseEvent) {
    const id = String(event.currentTarget.dataset.id || "");
    const question = (this.data.questions as QuestionView[]).find((item) => item._id === id);
    if (!question) {
      return;
    }
    const cart = [...(this.data.cart as Question[])];
    const index = cart.findIndex((item) => item._id === id);
    if (index >= 0) {
      cart.splice(index, 1);
    } else {
      cart.push(question);
    }
    savePrintCart(cart);
    this.setData({
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
  },
  handleCropFigure(event: WechatMiniprogram.BaseEvent) {
    const id = String(event.currentTarget.dataset.id || "");
    const question = (this.data.questions as QuestionView[]).find((item) => item._id === id);
    if (!question || !question.image_url) {
      wx.showToast({ title: "原题图片不存在", icon: "none" });
      return;
    }

    wx.showLoading({ title: "准备图片" });
    wx.cloud.downloadFile({
      fileID: question.image_url,
      success: (res) => {
        wx.hideLoading();
        if (!res.tempFilePath) {
          wx.showToast({ title: "图片下载失败", icon: "none" });
          return;
        }
        wx.navigateTo({
          url: `/pages/intake/crop/index?mode=figure&questionId=${encodeURIComponent(id)}&path=${encodeURIComponent(res.tempFilePath)}`
        });
      },
      fail: (error) => {
        wx.hideLoading();
        wx.showToast({ title: "图片下载失败", icon: "none" });
        console.error("download question image failed", JSON.stringify(error));
      }
    });
  },
  handleFigureUpdated(payload: { questionId?: string; figureImageUrl?: string }) {
    const questionId = payload?.questionId;
    const figureImageUrl = payload?.figureImageUrl;
    if (!questionId || !figureImageUrl) {
      return;
    }

    const updateQuestion = <T extends Question>(question: T): T =>
      question._id === questionId
        ? ({
            ...question,
            figure_image_url: figureImageUrl,
            hasFigureImage: true
          } as T)
        : question;
    const questions = (this.data.questions as QuestionView[]).map(updateQuestion);
    const cart = (this.data.cart as Question[]).map(updateQuestion);

    savePrintCart(cart);
    wx.setStorageSync(questionListKey, questions);
    this.setData({
      questions,
      cart,
      cartMap: toCartMap(cart),
      cartCount: cart.length
    });
  },
  handlePrintPreview() {
    if (Number(this.data.cartCount || 0) === 0) {
      wx.showToast({ title: "先选择几道题", icon: "none" });
      return;
    }
    wx.navigateTo({
      url: "/pages/library/print_preview/index"
    });
  }
});
