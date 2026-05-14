import { demoQuestions } from "../../utils/mock";
import { login } from "../../services/user";

Page({
  data: {
    creditBalance: 50,
    questionCount: demoQuestions.length,
    passedCount: 0
  },
  async onLoad() {
    const user = await login();
    this.setData({
      creditBalance: user.credit_balance
    });
  }
});
