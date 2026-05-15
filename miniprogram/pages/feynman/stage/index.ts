import type { FeynmanJudgeResult, Question, ReviewLog } from "../../../types/schema";
import { getLatestQuestion } from "../../../services/question";
import { getCurrentReviewLog, judgeFeynman, updateReviewResult } from "../../../services/review";

const recorder = wx.getRecorderManager();

Page({
  data: {
    question: null as Question | null,
    reviewLog: null as ReviewLog | null,
    isRecording: false,
    isSubmitting: false,
    showEditor: false,
    transcript: "",
    statusText: "屏幕只显示题目，请用自己的话讲出解题入口",
    judgeResult: null as FeynmanJudgeResult | null
  },
  onLoad() {
    const question = getLatestQuestion();
    const reviewLog = getCurrentReviewLog();
    this.setData({ question, reviewLog });
    recorder.onStop((res) => {
      this.handleRecordStop(res.tempFilePath);
    });
    recorder.onError(() => {
      this.setData({ isRecording: false, statusText: "录音失败，请重试" });
    });
  },
  handleRecordStart() {
    wx.authorize({
      scope: "scope.record",
      success: () => {
        this.setData({
          isRecording: true,
          statusText: "正在录音，讲清楚核心知识点和解题入口"
        });
        recorder.start({
          duration: 60000,
          sampleRate: 16000,
          numberOfChannels: 1,
          encodeBitRate: 48000,
          format: "mp3"
        });
      },
      fail: () => {
        this.setData({
          statusText: "需要授权麦克风后才能复述"
        });
        wx.showToast({ title: "请授权麦克风", icon: "none" });
      }
    });
  },
  handleRecordEnd() {
    if (!this.data.isRecording) {
      return;
    }
    recorder.stop();
    this.setData({
      isRecording: false,
      statusText: "正在整理你的讲解"
    });
  },
  handleRecordStop(_tempFilePath: string) {
    this.setData({
      showEditor: true,
      transcript: "我会先判断题目考的是哪个数学模型，再把题干条件转成方程或不等式，最后检查定义域和端点限制。",
      statusText: "请先修正转写文本，再提交裁判"
    });
  },
  handleTranscriptInput(event: WechatMiniprogram.Input) {
    this.setData({
      transcript: event.detail.value
    });
  },
  async handleSubmit() {
    const transcript = String(this.data.transcript || "").trim();
    const question = this.data.question as Question;
    const reviewLog = this.data.reviewLog as ReviewLog | null;

    if (!question?._id) {
      wx.showToast({ title: "请先录入真实错题", icon: "none" });
      return;
    }

    if (!transcript) {
      wx.showToast({ title: "请先补充复述文本", icon: "none" });
      return;
    }

    this.setData({ isSubmitting: true });
    try {
      const result = await judgeFeynman({
        questionId: question._id,
        ocrContent: question.ocr_content,
        transcript
      });
      await updateReviewResult({
        reviewLogId: reviewLog?._id || "",
        questionId: question._id,
        is_passed: result.is_passed,
        feynman_transcript: transcript
      });
      this.setData({
        judgeResult: result,
        showEditor: false,
        statusText: result.is_passed ? "本轮通过" : "本轮未通过，明天重新复习"
      });
    } catch (error) {
      wx.showToast({ title: "提交失败，请重试", icon: "none" });
    } finally {
      this.setData({ isSubmitting: false });
    }
  },
  handleDone() {
    wx.switchTab({ url: "/pages/home/index" });
  }
});
