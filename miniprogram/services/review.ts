import type {
  CreateReviewLogsPayload,
  CreateReviewLogsResult,
  EbbinghausStep,
  FeynmanJudgeResult,
  JudgeFeynmanPayload,
  Question,
  ReviewLog,
  ReviewOverview,
  UpdateReviewResult,
  UpdateReviewResultPayload
} from "../types/schema";
import { demoQuestion } from "../utils/mock";
import { callCloudFunction } from "./cloud";
import { getLatestQuestion } from "./question";

const reviewLogsKey = "review.logs";
const currentReviewLogKey = "review.current";
const reviewSteps: EbbinghausStep[] = [1, 3, 7, 15];

export function saveLocalReviewLogs(logs: ReviewLog[]): void {
  wx.setStorageSync(reviewLogsKey, logs);
}

export function getLocalReviewLogs(): ReviewLog[] {
  return (wx.getStorageSync(reviewLogsKey) as ReviewLog[]) || [];
}

export function saveCurrentReviewLog(log: ReviewLog): void {
  wx.setStorageSync(currentReviewLogKey, log);
}

export function getCurrentReviewLog(): ReviewLog | null {
  return (wx.getStorageSync(currentReviewLogKey) as ReviewLog) || null;
}

export async function createReviewLogs(questionId: string): Promise<ReviewLog[]> {
  const response = await callCloudFunction<CreateReviewLogsResult, CreateReviewLogsPayload>({
    name: "createReviewLogs",
    data: { questionId },
    allowMock: true
  });

  if (response.ok && response.data?.logs) {
    saveLocalReviewLogs(response.data.logs);
    return response.data.logs;
  }

  const logs = createMockReviewLogs(questionId);
  saveLocalReviewLogs(logs);
  return logs;
}

export function getReviewOverview(): ReviewOverview {
  const logs = getLocalReviewLogs();
  const latest = getLatestQuestion();
  const question = latest || demoQuestion;
  const today = formatDate(new Date());
  const pendingDueLogs = logs.filter((log) => log.status === "pending" && log.scheduled_date <= today);
  const todayQuestions: Question[] = pendingDueLogs.length ? [question] : [demoQuestion];
  const reviewStats = reviewSteps.map((step) => {
    const stepLogs = logs.filter((log) => log.ebbinghaus_step === step);
    const done = stepLogs.filter((log) => log.status === "passed").length;
    const total = stepLogs.length;
    return {
      step,
      done,
      total,
      percent: total ? Math.round((done / total) * 100) : 0
    };
  });

  return {
    todayCount: pendingDueLogs.length || 1,
    reviewStats,
    todayQuestions
  };
}

export function getNextPendingReviewLog(): ReviewLog | null {
  const today = formatDate(new Date());
  const logs = getLocalReviewLogs()
    .filter((log) => log.status === "pending" && log.scheduled_date <= today)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  return logs[0] || getLocalReviewLogs().find((log) => log.status === "pending") || null;
}

export async function judgeFeynman(payload: JudgeFeynmanPayload): Promise<FeynmanJudgeResult> {
  const response = await callCloudFunction<FeynmanJudgeResult, JudgeFeynmanPayload>({
    name: "judgeFeynman",
    data: payload,
    allowMock: true
  });

  if (response.ok && response.data) {
    return response.data;
  }

  return {
    is_passed: payload.transcript.trim().length >= 20,
    feedback:
      payload.transcript.trim().length >= 20
        ? "方向基本正确，已经讲到核心条件和解题入口。"
        : "复述还不够完整，请补充题目条件如何转化为解题入口。"
  };
}

export async function updateReviewResult(payload: UpdateReviewResultPayload): Promise<UpdateReviewResult> {
  const response = await callCloudFunction<UpdateReviewResult, UpdateReviewResultPayload>({
    name: "updateReviewResult",
    data: payload,
    allowMock: true
  });

  if (response.ok && response.data) {
    mergeLocalReviewResult(response.data);
    return response.data;
  }

  const fallback = createLocalReviewResult(payload);
  mergeLocalReviewResult(fallback);
  return fallback;
}

function mergeLocalReviewResult(result: UpdateReviewResult): void {
  const logs = getLocalReviewLogs();
  const nextLogs = logs.map((log) => (log._id === result.log._id ? result.log : log));
  if (result.nextLog && !nextLogs.some((log) => log._id === result.nextLog?._id)) {
    nextLogs.push(result.nextLog);
  }
  saveLocalReviewLogs(nextLogs);
  saveCurrentReviewLog(result.log);
}

function createLocalReviewResult(payload: UpdateReviewResultPayload): UpdateReviewResult {
  const current = getCurrentReviewLog();
  const now = Date.now();
  const log: ReviewLog = {
    ...(current as ReviewLog),
    _id: payload.reviewLogId,
    question_id: payload.questionId,
    status: payload.is_passed ? "passed" : "failed",
    feynman_transcript: payload.feynman_transcript,
    created_at: current?.created_at || now
  };

  if (payload.is_passed) {
    return {
      log,
      question_status: current?.ebbinghaus_step === 15 ? 2 : 1
    };
  }

  return {
    log,
    nextLog: {
      _id: `mock-review-retry-${now}`,
      openid: "demo-openid",
      question_id: payload.questionId,
      scheduled_date: formatDate(addDays(new Date(), 1)),
      ebbinghaus_step: 1,
      status: "pending",
      feynman_transcript: "",
      created_at: now
    }
  };
}

function createMockReviewLogs(questionId: string): ReviewLog[] {
  const now = new Date();
  return reviewSteps.map((step) => ({
    _id: `mock-review-${questionId}-${step}`,
    openid: "demo-openid",
    question_id: questionId,
    scheduled_date: formatDate(addDays(now, step)),
    ebbinghaus_step: step,
    status: "pending",
    feynman_transcript: "",
    created_at: Date.now()
  }));
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
