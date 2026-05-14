import { getLatestQuestion, saveDiagnosis } from "../../../services/question";
import { createReviewLogs } from "../../../services/review";

const defaultTags = ["知识盲区", "审题错误", "计算粗心", "模型混淆", "条件遗漏", "单位/符号错误"];

function mapTags(tags: string[]): Record<string, boolean> {
  return tags.reduce<Record<string, boolean>>((memo, tag) => {
    memo[tag] = true;
    return memo;
  }, {});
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
    this.setData({
      questionId: query.id || latest?._id || "",
      selectedTags: latest?.tags?.length ? latest.tags : ["知识盲区"],
      selectedTagsMap: mapTags(latest?.tags?.length ? latest.tags : ["知识盲区"]),
      antiMistakeAction: latest?.anti_mistake_action || ""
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
      await saveDiagnosis({
        questionId,
        tags,
        anti_mistake_action: antiMistakeAction
      });
      await createReviewLogs(questionId);
      wx.showModal({
        title: "复习计划已生成",
        content: "已安排 1、3、7、15 天复习。",
        showCancel: false,
        success: () => {
          wx.switchTab({ url: "/pages/home/index" });
        }
      });
    } catch (error) {
      wx.showToast({ title: "保存失败，请重试", icon: "none" });
    } finally {
      this.setData({ isSaving: false });
    }
  }
});
