import { login } from "../../services/user";
import { listQuestions } from "../../services/question";

Page({
  data: {
    creditBalance: 50,
    questionCount: 0,
    passedCount: 0
  },
  async onLoad() {
    const user = await login();
    const questions = await listQuestions();
    this.setData({
      creditBalance: user.credit_balance,
      questionCount: questions.length,
      passedCount: questions.filter((question) => question.status === 2).length
    });
  },
  handleHelp() {
    wx.navigateTo({
      url: "/pages/help/index"
    });
  },
  handleProductIntro() {
    wx.navigateTo({
      url: "/pages/product_intro/index"
    });
  },
  handleFeedback() {
    wx.navigateTo({
      url: "/pages/feedback/index?source=settings"
    });
  }
});
