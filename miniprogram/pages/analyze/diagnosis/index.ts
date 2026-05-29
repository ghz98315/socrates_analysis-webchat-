import { getLatestQuestion, saveDiagnosis } from "../../../services/question";
import { createReviewLogs } from "../../../services/review";

const defaultTags = ["知识盲区", "审题错误", "计算粗心", "模型混淆", "条件遗漏", "单位/符号错误"];
const feedbackInviteHandledKey = "feedback.invite.handled";
const feedbackSubmittedKey = "feedback.invite.submitted";
const questionListKey = "question.list";

function mergeQuestionList(question: { _id?: string }): void {
  if (!question?._id) {
    return;
  }
  const list = (wx.getStorageSync(questionListKey) as Array<{ _id?: string }>) || [];
  const next = [question, ...list.filter((item) => item && item._id !== question._id)];
  wx.setStorageSync(questionListKey, next);
}

function mapTags(tags: string[]): Record<string, boolean> {
  return tags.reduce<Record<string, boolean>>((memo, tag) => {
    memo[tag] = true;
    return memo;
  }, {});
}

function compactAction(text: unknown): string {
  return String(text || "")
    .replace(/[。；;,.，]/g, "，")
    .split("，")
    .map((item) => item.trim())
    .find((item) => item.length >= 8 && item.length <= 28) || "";
}

function inferRecommendedAction(content: string, steps: { pitfall?: string } | null): string {
  const pitfallAction = compactAction(steps?.pitfall);
  if (pitfallAction) {
    return pitfallAction;
  }
  if (/角|cos|sin|tan|√|sqrt|\\circ|°/.test(content)) {
    return "先标角度单位，再代入公式。";
  }
  if (/函数|方程|不等式|图像/.test(content)) {
    return "先把条件逐条转成式子。";
  }
  if (/面积|周长|体积|圆|三角形|平行/.test(content)) {
    return "先在图上标出已知量。";
  }
  return "先圈限制条件，再开始列式。";
}

Page({
  data: {
    questionId: "",
    tagOptions: defaultTags,
    selectedTags: ["知识盲区"],
    selectedTagsMap: mapTags(["知识盲区"]),
    customTag: "",
    recommendedAction: "下次先圈出题干中的限制条件，再开始列式。",
    antiMistakeAction: "",
    isSaving: false
  },
  onLoad(query: Record<string, string>) {
    const latest = getLatestQuestion();
    const steps = wx.getStorageSync("ai.steps.latest") || null;
    const recommendedAction = inferRecommendedAction(latest?.ocr_content || "", steps);
    this.setData({
      questionId: query.id || latest?._id || "",
      selectedTags: latest?.tags?.length ? latest.tags : ["知识盲区"],
      selectedTagsMap: mapTags(latest?.tags?.length ? latest.tags : ["知识盲区"]),
      recommendedAction,
      antiMistakeAction: latest?.anti_mistake_action || recommendedAction
    });
  },
  handleToggleTag(event: WechatMiniprogram.BaseEvent) {
    const tag = String(event.currentTarget.dataset.tag || "");
    if (!tag) {
      return;
    }
    const selected = new Set(this.data.selectedTags as string[]);
    if (selected.has(tag)) {
      selected.delete(tag);
    } else {
      selected.add(tag);
    }
    const selectedTags = Array.from(selected);
    this.setData({
      selectedTags,
      selectedTagsMap: mapTags(selectedTags)
    });
  },
  handleCustomTagInput(event: WechatMiniprogram.Input) {
    this.setData({
      customTag: event.detail.value.trim()
    });
  },
  handleAddTag() {
    const tag = String(this.data.customTag || "").trim();
    if (!tag) {
      return;
    }
    const tagOptions = Array.from(new Set([...(this.data.tagOptions as string[]), tag]));
    const selectedTags = Array.from(new Set([...(this.data.selectedTags as string[]), tag]));
    this.setData({
      tagOptions,
      selectedTags,
      selectedTagsMap: mapTags(selectedTags),
      customTag: ""
    });
  },
  handleAdoptAction() {
    this.setData({
      antiMistakeAction: this.data.recommendedAction
    });
  },
  handleActionInput(event: WechatMiniprogram.Input) {
    this.setData({
      antiMistakeAction: event.detail.value
    });
  },
  async handleSave() {
    const questionId = String(this.data.questionId || "");
    const tags = this.data.selectedTags as string[];
    const antiMistakeAction = String(this.data.antiMistakeAction || "").trim();

    if (!questionId) {
      wx.showToast({ title: "缺少错题信息", icon: "none" });
      return;
    }

    if (tags.length === 0 || !antiMistakeAction) {
      wx.showToast({ title: "请选择标签并填写动作", icon: "none" });
      return;
    }

    this.setData({ isSaving: true });
    try {
      const question = await saveDiagnosis({
        questionId,
        tags,
        anti_mistake_action: antiMistakeAction
      });
      mergeQuestionList(question);
      await createReviewLogs(questionId);
      wx.showModal({
        title: "复习计划已生成",
        content: "已安排 1、3、7、15 天复习。",
        showCancel: false,
        success: () => {
          this.handlePlanCreated();
        }
      });
    } catch (error) {
      wx.showToast({ title: "保存失败，请重试", icon: "none" });
    } finally {
      this.setData({ isSaving: false });
    }
  },

  handlePlanCreated() {
    if (!this.shouldInviteFeedback()) {
      wx.switchTab({ url: "/pages/home/index" });
      return;
    }

    wx.setStorageSync(feedbackInviteHandledKey, {
      source: "diagnosis_complete",
      handled_at: Date.now()
    });

    wx.showModal({
      title: "这次录题体验顺利吗？",
      content: "欢迎说说哪里卡住了，帮助我们改进识别、裁剪和试卷生成。",
      confirmText: "提建议",
      cancelText: "稍后",
      success: (modalRes) => {
        if (modalRes.confirm) {
          wx.navigateTo({
            url: "/pages/feedback/index?source=diagnosis_complete"
          });
          return;
        }
        wx.switchTab({ url: "/pages/home/index" });
      },
      fail: () => {
        wx.switchTab({ url: "/pages/home/index" });
      }
    });
  },

  shouldInviteFeedback() {
    return !wx.getStorageSync(feedbackSubmittedKey) && !wx.getStorageSync(feedbackInviteHandledKey);
  }
});
