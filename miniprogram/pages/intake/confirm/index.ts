import type { CropDraft } from "../../../types/intake";
import type { OcrQuestionResult, QuestionStatus, QuestionType } from "../../../types/schema";
import { getCropDraft } from "../../../services/intake";
import { questionTypeOptions, recognizeQuestion } from "../../../services/ocr";
import { uploadQuestion } from "../../../services/question";

Page({
  data: {
    isRecognizing: false,
    isSaving: false,
    draft: {
      originalPath: "",
      croppedPath: "",
      fileId: ""
    } as CropDraft,
    ocrResult: null as OcrQuestionResult | null,
    ocrContent: "",
    questionType: 3 as QuestionType,
    questionTypeOptions
  },
  onLoad() {
    const draft = getCropDraft();
    if (!draft) {
      wx.showToast({
        title: "请先裁剪错题",
        icon: "none"
      });
      wx.navigateBack();
      return;
    }
    this.setData({
      draft
    });
  },
  handleImageError() {
    wx.showToast({
      title: "图片加载失败",
      icon: "none"
    });
  },
  handleRetake() {
    wx.navigateBack();
  },
  async handleNext() {
    const data = this.data as {
      draft: CropDraft;
      ocrResult: OcrQuestionResult | null;
      ocrContent: string;
      questionType: QuestionType;
    };

    if (data.ocrResult) {
      this.showMistakeTypeDialog(data);
      return;
    }

    this.setData({ isRecognizing: true });
    try {
      const result = await recognizeQuestion(data.draft.fileId);
      this.setData({
        ocrResult: result,
        ocrContent: result.ocr_content,
        questionType: result.question_type
      });
    } catch (error) {
      wx.showToast({
        title: "识别失败，请重试",
        icon: "none"
      });
    } finally {
      this.setData({ isRecognizing: false });
    }
  },
  handleOcrInput(event: WechatMiniprogram.Input) {
    this.setData({
      ocrContent: event.detail.value
    });
  },
  handleTypeChange(event: WechatMiniprogram.BaseEvent) {
    const value = Number(event.currentTarget.dataset.value) as QuestionType;
    this.setData({
      questionType: value
    });
  },
  showMistakeTypeDialog(data: { draft: CropDraft; ocrContent: string; questionType: QuestionType }) {
    wx.showActionSheet({
      itemList: ["粗心失误，直接归档", "真不会，进入拆解"],
      success: async (res) => {
        const status: QuestionStatus = res.tapIndex === 0 ? 0 : 1;
        await this.saveQuestion(data, status);
      }
    });
  },
  async saveQuestion(data: { draft: CropDraft; ocrContent: string; questionType: QuestionType }, status: QuestionStatus) {
    const content = data.ocrContent.trim();
    if (!content) {
      wx.showToast({
        title: "请先确认题干文本",
        icon: "none"
      });
      return;
    }

    this.setData({ isSaving: true });
    try {
      const question = await uploadQuestion({
        image_url: data.draft.fileId,
        ocr_content: content,
        question_type: data.questionType,
        subject: "math",
        status
      });

      if (status === 0) {
        wx.showModal({
          title: "已归档",
          content: "这道题已按粗心失误归档，不进入复习和组卷。",
          showCancel: false,
          success: () => {
            wx.switchTab({ url: "/pages/home/index" });
          }
        });
        return;
      }

      wx.navigateTo({
        url: `/pages/analyze/socratic/index?id=${encodeURIComponent(question._id)}`
      });
    } catch (error) {
      wx.showToast({
        title: "保存失败，请重试",
        icon: "none"
      });
    } finally {
      this.setData({ isSaving: false });
    }
  }
});
