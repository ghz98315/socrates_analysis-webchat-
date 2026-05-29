import type {
  CreateReviewLogsPayload,
  CreateReviewLogsResult,
  EbbinghausStep,
  FeynmanJudgeResult,
  JudgeFeynmanPayload,
  Question,
  ListReviewLogsPayload,
  ListReviewLogsResult,
  ReviewLog,
  ReviewOverview,
  UpdateReviewResult,
  UpdateReviewResultPayload
} from "../types/schema";
import { callCloudFunction } from "./cloud";
import { getLatestQuestion } from "./question";

const reviewLogsKey = "review.logs";
const currentReviewLogKey = "review.current";
const reviewSteps: EbbinghausStep[] = [1, 3, 7, 15];

export function saveLocalReviewLogs(logs: ReviewLog[]): void {
  const existing = getLocalReviewLogs();
  const map = new Map<string, ReviewLog>();
  [...existing, ...logs].forEach((log) => {
    const key = log._id || `${log.question_id}-${log.ebbinghaus_step}-${log.scheduled_date}`;
    map.set(key, log);
  });
  wx.setStorageSync(reviewLogsKey, Array.from(map.values()));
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
    allowMock: false
  });

  if (response.ok && response.data?.logs) {
    saveLocalReviewLogs(response.data.logs);
    return response.data.logs;
  }

  return [];
}

export async function listReviewLogs(payload: ListReviewLogsPayload = {}): Promise<ReviewLog[]> {
  const response = await callCloudFunction<ListReviewLogsResult, ListReviewLogsPayload>({
    name: "listReviewLogs",
    data: payload,
    allowMock: false
  });

  if (response.ok && response.data?.logs) {
    saveLocalReviewLogs(response.data.logs);
    return response.data.logs;
  }

  return getLocalReviewLogs();
}

export function getReviewOverview(): ReviewOverview {
  const logs = getLocalReviewLogs();
  const latest = getLatestQuestion();
  const today = formatDate(new Date());
  const questionList = ((wx.getStorageSync("question.list") as Question[]) || []).filter(Boolean);
  const questionMap = [latest, ...questionList].filter(Boolean).reduce<Record<string, Question>>((memo, question) => {
    memo[(question as Question)._id] = question as Question;
    return memo;
  }, {});
  const seenQuestionIds = new Set<string>();
  const pendingDueLogs = logs
    .filter((log) => log.status === "pending" && log.scheduled_date <= today)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const todayQuestions: Question[] = pendingDueLogs
    .map((log) => {
      const question = questionMap[log.question_id];
      if (!question || seenQuestionIds.has(question._id)) {
        return null;
      }
      seenQuestionIds.add(question._id);
      return question;
    })
    .filter(Boolean) as Question[];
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
    todayCount: pendingDueLogs.length,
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
    allowMock: false
  });

  if (response.ok && response.data) {
    mergeLocalReviewResult(response.data);
    return response.data;
  }

  throw new Error(response.error?.message || "复习结果保存失败");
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

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
