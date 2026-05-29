const defaultTags = ["知识盲区", "审题错误", "计算粗心", "模型混淆", "条件遗漏", "单位/符号错误"];
const feedbackInviteHandledKey = "feedback.invite.handled";
const feedbackSubmittedKey = "feedback.invite.submitted";
const questionListKey = "question.list";
const reviewLogsKey = "review.logs";

function mergeQuestionList(question) {
  if (!question || !question._id) {
    return;
  }
  const list = wx.getStorageSync(questionListKey) || [];
  const next = [question, ...list.filter((item) => item && item._id !== question._id)];
  wx.setStorageSync(questionListKey, next);
}

function mergeReviewLogs(newLogs) {
  const existing = wx.getStorageSync(reviewLogsKey) || [];
  const map = new Map();
  [...existing, ...newLogs].forEach((log) => {
    if (!log) {
      return;
    }
    const key = log._id || `${log.question_id}-${log.ebbinghaus_step}-${log.scheduled_date}`;
    map.set(key, log);
  });
  const next = Array.from(map.values());
  wx.setStorageSync(reviewLogsKey, next);
  return next;
}

function mapTags(tags) {
  return tags.reduce((memo, tag) => {
    memo[tag] = true;
    return memo;
  }, {});
}

function compactAction(text) {
  return String(text || "")
    .replace(/[。；;,.，]/g, "，")
    .split("，")
    .map((item) => item.trim())
    .find((item) => item.length >= 8 && item.length <= 28);
}

function inferRecommendedAction(question, steps) {
  const content = String((question && question.ocr_content) || "");
  const pitfallAction = compactAction(steps && steps.pitfall);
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

  onLoad(query) {
    console.log("diagnosis page js loaded v2");
    const latest = wx.getStorageSync("question.latest") || {};
    const steps = wx.getStorageSync("ai.steps.latest") || null;
    const selectedTags = latest.tags && latest.tags.length ? latest.tags : ["知识盲区"];
    const recommendedAction = inferRecommendedAction(latest, steps);
    this.setData({
      questionId: (query && query.id) || latest._id || "",
      selectedTags,
      selectedTagsMap: mapTags(selectedTags),
      recommendedAction,
      antiMistakeAction: latest.anti_mistake_action || recommendedAction
    });
  },

  handleToggleTag(event) {
    const tag = String(event.currentTarget.dataset.tag || "");
    if (!tag) {
      return;
    }
    const selected = new Set(this.data.selectedTags);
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

  handleCustomTagInput(event) {
    this.setData({
      customTag: String(event.detail.value || "").trim()
    });
  },

  handleAddTag() {
    const tag = String(this.data.customTag || "").trim();
    if (!tag) {
      return;
    }
    const tagOptions = Array.from(new Set([...this.data.tagOptions, tag]));
    const selectedTags = Array.from(new Set([...this.data.selectedTags, tag]));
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

  handleActionInput(event) {
    this.setData({
      antiMistakeAction: event.detail.value
    });
  },

  handleSave() {
    const questionId = String(this.data.questionId || "");
    const tags = this.data.selectedTags;
    const antiMistakeAction = String(this.data.antiMistakeAction || "").trim();

    if (!questionId) {
      wx.showToast({ title: "缺少错题信息", icon: "none" });
      return;
    }

    if (!tags.length || !antiMistakeAction) {
      wx.showToast({ title: "请选择标签并填写动作", icon: "none" });
      return;
    }

    this.setData({ isSaving: true });
    wx.cloud.callFunction({
      name: "saveDiagnosis",
      data: {
        questionId,
        tags,
        anti_mistake_action: antiMistakeAction
      },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok) {
          const message = result.error && result.error.message ? result.error.message : "保存失败";
          wx.showToast({ title: message, icon: "none" });
          console.error("saveDiagnosis failed", JSON.stringify(result));
          return;
        }
        wx.setStorageSync("question.latest", result.data.question);
        mergeQuestionList(result.data.question);
        this.createReviewLogs(questionId);
      },
      fail: (error) => {
        wx.showToast({ title: "保存失败", icon: "none" });
        console.error("saveDiagnosis call failed", JSON.stringify(error));
        this.setData({ isSaving: false });
      }
    });
  },

  createReviewLogs(questionId) {
    wx.cloud.callFunction({
      name: "createReviewLogs",
      data: { questionId },
      success: (res) => {
        const result = res.result || {};
        if (!result.ok) {
          console.error("createReviewLogs failed", JSON.stringify(result));
        } else if (result.data && Array.isArray(result.data.logs)) {
          const logs = mergeReviewLogs(result.data.logs);
          const firstPending = logs.find((log) => log.status === "pending") || logs[0];
          if (firstPending) {
            wx.setStorageSync("review.current", firstPending);
          }
        }
        wx.showModal({
          title: "复习计划已生成",
          content: "已安排 1、3、7、15 天复习。",
          showCancel: false,
          success: () => {
            this.handlePlanCreated();
          }
        });
      },
      fail: (error) => {
        console.error("createReviewLogs call failed", JSON.stringify(error));
        wx.showToast({ title: "计划生成失败", icon: "none" });
      },
      complete: () => {
        this.setData({ isSaving: false });
      }
    });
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
