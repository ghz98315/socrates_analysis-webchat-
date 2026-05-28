import type { FeynmanJudgeResult, Question, ReviewLog } from "../../../types/schema";

type AsrFunctionResult = {
  ok?: boolean;
  data?: {
    transcript?: string;
  };
  error?: {
    code?: string;
    message?: string;
    detail?: {
      code?: string;
      name?: string;
      errCode?: string | number;
      message?: string;
      errMsg?: string;
      requestId?: string;
    };
  };
};

type RecorderStopResult = {
  tempFilePath: string;
  duration?: number;
  fileSize?: number;
};

type ReviewLogsFunctionResult = {
  ok?: boolean;
  data?: {
    logs?: ReviewLog[];
  };
};

const recorder = wx.getRecorderManager();

Page({
  data: {
    question: null as Question | null,
    reviewLog: null as ReviewLog | null,
    isRecording: false,
    isTranscribing: false,
    isSubmitting: false,
    showEditor: false,
    transcript: "",
    asrErrorText: "",
    statusText: "屏幕只显示题目，请用自己的话讲出解题入口",
    judgeResult: null as FeynmanJudgeResult | null
  },

  onLoad() {
    const question = wx.getStorageSync("question.latest") || null;
    const reviewLog = wx.getStorageSync("review.current") || null;
    this.setData({ question, reviewLog });

    recorder.onStop((res) => {
      this.handleRecordStop(res);
    });
    recorder.onError((error) => {
      console.error("recorder error", JSON.stringify(error));
      this.setData({ isRecording: false, statusText: "录音失败，请重试" });
    });
  },

  handleRecordStart() {
    wx.authorize({
      scope: "scope.record",
      success: () => {
        this.setData({
          isRecording: true,
          asrErrorText: "",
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
        this.setData({ statusText: "需要授权麦克风后才能复述" });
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

  handleRecordStop(recordResult: RecorderStopResult) {
    const tempFilePath = recordResult.tempFilePath;
    if (!tempFilePath) {
      this.openManualTranscript("录音文件无效，请手动输入复述文本");
      return;
    }

    console.log("record stopped", JSON.stringify({
      tempFilePath,
      duration: recordResult.duration || 0,
      fileSize: recordResult.fileSize || 0
    }));
    this.setData({
      isTranscribing: true,
      statusText: "正在转写你的讲解"
    });

    wx.cloud.uploadFile({
      cloudPath: `asr/${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`,
      filePath: tempFilePath,
      success: (res) => {
        console.log("upload audio success", JSON.stringify({
          fileID: res.fileID,
          duration: recordResult.duration || 0,
          fileSize: recordResult.fileSize || 0
        }));
        this.callAsr(res.fileID, {
          duration: recordResult.duration || 0,
          fileSize: recordResult.fileSize || 0
        });
      },
      fail: (error) => {
        console.error("upload audio failed", JSON.stringify(error));
        this.openManualTranscript("录音上传失败，请手动输入复述文本");
      }
    });
  },

  callAsr(fileId: string, meta: { duration: number; fileSize: number }) {
    wx.cloud.callFunction({
      name: "asrTranscript",
      data: {
        fileId,
        voiceFormat: "mp3",
        duration: meta.duration,
        fileSize: meta.fileSize
      },
      success: (res) => {
        const result = (res.result || {}) as AsrFunctionResult;
        if (!result.ok || !result.data || !result.data.transcript) {
          const message = this.formatAsrError(result);
          console.error("asrTranscript failed", JSON.stringify(result));
          this.openManualTranscript(message);
          return;
        }

        this.setData({
          isTranscribing: false,
          showEditor: true,
          transcript: result.data.transcript,
          asrErrorText: "",
          statusText: "请先修正转写文本，再提交裁判"
        });
      },
      fail: (error) => {
        console.error("asrTranscript call failed", JSON.stringify(error));
        this.openManualTranscript(`转写调用失败：${error.errMsg || "请手动输入"}`);
      }
    });
  },

  formatAsrError(result: AsrFunctionResult): string {
    const error = result.error || {};
    const code = error.code || "ASR_ERROR";
    const detail = error.detail || {};
    const detailCode = detail.code || detail.name || detail.errCode || "";
    const detailMessage = detail.message || detail.errMsg || "";
    const requestId = detail.requestId ? ` requestId=${detail.requestId}` : "";
    const reason = detailCode || detailMessage ? `：${[detailCode, detailMessage].filter(Boolean).join(" ")}` : "";
    const message = error.message || "转写失败，请手动输入";
    return `${message}（${code}${requestId}）${reason}`;
  },

  openManualTranscript(message: string) {
    this.setData({
      isTranscribing: false,
      showEditor: true,
      transcript: this.data.transcript || "",
      asrErrorText: message,
      statusText: "请手动输入或修正复述文本"
    });
    wx.showToast({ title: message, icon: "none" });
  },

  handleTranscriptInput(event: WechatMiniprogram.Input) {
    this.setData({
      transcript: event.detail.value
    });
  },

  handleSubmit() {
    const transcript = String(this.data.transcript || "").trim();
    const question = this.data.question as Question | null;

    if (!question || !question._id) {
      wx.showToast({ title: "请先录入真实错题", icon: "none" });
      console.error("feynman submit blocked: missing real question", JSON.stringify({ question }));
      return;
    }

    if (!transcript) {
      wx.showToast({ title: "请先补充复述文本", icon: "none" });
      return;
    }

    this.setData({ isSubmitting: true });
    const submitTimeout = setTimeout(() => {
      if (this.data.isSubmitting) {
        console.error("judgeFeynman client timeout", JSON.stringify({ questionId: question._id }));
        wx.showToast({ title: "裁判超时，请查看云函数日志", icon: "none" });
        this.setData({ isSubmitting: false });
      }
    }, 30000);

    wx.cloud.callFunction({
      name: "judgeFeynman",
      data: {
        questionId: question._id,
        ocrContent: question.ocr_content,
        subQuestions: question.sub_questions || [],
        options: question.options || [],
        transcript
      },
      success: (res) => {
        clearTimeout(submitTimeout);
        const result = (res.result || {}) as {
          ok?: boolean;
          data?: FeynmanJudgeResult;
          error?: { message?: string };
        };
        if (!result.ok || !result.data) {
          const message = result.error?.message || "裁判失败";
          wx.showToast({ title: message, icon: "none" });
          console.error("judgeFeynman failed", JSON.stringify(result));
          this.setData({ isSubmitting: false });
          return;
        }

        this.ensureReviewLog(question._id, (reviewLog) => {
          if (!reviewLog || !reviewLog._id) {
            wx.showToast({ title: "复习记录不存在", icon: "none" });
            console.error("review log missing before updateReviewResult", JSON.stringify({ questionId: question._id }));
            this.setData({ isSubmitting: false });
            return;
          }

          this.updateReviewResult({
            reviewLogId: reviewLog._id,
            questionId: question._id,
            is_passed: result.data!.is_passed,
            feynman_transcript: transcript
          }, result.data);
        });
      },
      fail: (error) => {
        clearTimeout(submitTimeout);
        wx.showToast({ title: "裁判失败", icon: "none" });
        console.error("judgeFeynman call failed", JSON.stringify(error));
        this.setData({ isSubmitting: false });
      }
    });
  },

  ensureReviewLog(questionId: string, callback: (reviewLog: ReviewLog | null) => void) {
    const today = new Date().toISOString().slice(0, 10);
    const current = (this.data.reviewLog || wx.getStorageSync("review.current") || null) as ReviewLog | null;
    if (current && current._id && current.question_id === questionId && !String(current._id).startsWith("mock-")) {
      callback(current);
      return;
    }

    const localLogs = (wx.getStorageSync("review.logs") || []) as ReviewLog[];
    const matched = localLogs
      .filter((log) => log && log._id && log.question_id === questionId && log.status === "pending" && !String(log._id).startsWith("mock-"))
      .sort((a, b) => String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || "")));
    const localLog = matched.find((log) => String(log.scheduled_date || "") <= today) || matched[0];
    if (localLog) {
      wx.setStorageSync("review.current", localLog);
      this.setData({ reviewLog: localLog });
      callback(localLog);
      return;
    }

    wx.cloud.callFunction({
      name: "createReviewLogs",
      data: { questionId },
      success: (res) => {
        const result = (res.result || {}) as ReviewLogsFunctionResult;
        if (!result.ok || !result.data || !Array.isArray(result.data.logs)) {
          console.error("createReviewLogs before update failed", JSON.stringify(result));
          callback(null);
          return;
        }

        wx.setStorageSync("review.logs", result.data.logs);
        const pending = result.data.logs
          .filter((log) => log && log.status === "pending")
          .sort((a, b) => String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || "")));
        const nextLog = pending.find((log) => String(log.scheduled_date || "") <= today) || pending[0] || result.data.logs[0];
        if (nextLog) {
          wx.setStorageSync("review.current", nextLog);
          this.setData({ reviewLog: nextLog });
        }
        callback(nextLog || null);
      },
      fail: (error) => {
        console.error("createReviewLogs before update call failed", JSON.stringify(error));
        callback(null);
      }
    });
  },

  updateReviewResult(payload: {
    reviewLogId: string;
    questionId: string;
    is_passed: boolean;
    feynman_transcript: string;
  }, judgeResult: FeynmanJudgeResult) {
    wx.cloud.callFunction({
      name: "updateReviewResult",
      data: payload,
      success: (res) => {
        const result = res.result as { ok?: boolean } | undefined;
        if (!result?.ok) {
          console.error("updateReviewResult failed", JSON.stringify(result));
        }
        this.setData({
          judgeResult,
          showEditor: false,
          statusText: judgeResult.is_passed ? "本轮通过" : "本轮未通过，明天重新复习"
        });
      },
      fail: (error) => {
        console.error("updateReviewResult call failed", JSON.stringify(error));
        this.setData({
          judgeResult,
          showEditor: false,
          statusText: judgeResult.is_passed ? "本轮通过" : "本轮未通过，明天重新复习"
        });
      },
      complete: () => {
        this.setData({ isSubmitting: false });
      }
    });
  },

  handleDone() {
    wx.switchTab({ url: "/pages/home/index" });
  }
});
