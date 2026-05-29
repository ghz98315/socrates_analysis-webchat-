import type {
  Question,
  ListQuestionsPayload,
  ListQuestionsResult,
  SaveDiagnosisPayload,
  SaveDiagnosisResult,
  UploadQuestionPayload,
  UploadQuestionResult
} from "../types/schema";
import { callCloudFunction } from "./cloud";

const latestQuestionKey = "question.latest";
const questionListKey = "question.list";
const printCartKey = "library.printCart";

export function saveLatestQuestion(question: Question): void {
  wx.setStorageSync(latestQuestionKey, question);
  mergeLocalQuestion(question);
}

export function getLatestQuestion(): Question | null {
  return (wx.getStorageSync(latestQuestionKey) as Question) || null;
}

export function getPrintCart(): Question[] {
  return (wx.getStorageSync(printCartKey) as Question[]) || [];
}

export function savePrintCart(questions: Question[]): void {
  wx.setStorageSync(printCartKey, questions);
}

export function saveLocalQuestions(questions: Question[]): void {
  wx.setStorageSync(questionListKey, questions);
}

function mergeLocalQuestion(question: Question): void {
  const list = (wx.getStorageSync(questionListKey) as Question[]) || [];
  const next = [question, ...list.filter((item) => item._id !== question._id)];
  wx.setStorageSync(questionListKey, next);
}

export async function uploadQuestion(payload: UploadQuestionPayload): Promise<Question> {
  const response = await callCloudFunction<UploadQuestionResult, UploadQuestionPayload>({
    name: "uploadQuestion",
    data: payload,
    allowMock: true
  });

  if (response.ok && response.data?.question) {
    saveLatestQuestion(response.data.question);
    return response.data.question;
  }

  const question = {
    _id: `mock-question-${Date.now()}`,
    openid: "demo-openid",
    image_url: payload.image_url,
    figure_image_url: payload.figure_image_url,
    ocr_content: payload.ocr_content,
    sub_questions: payload.sub_questions || [],
    options: payload.options || [],
    question_type: payload.question_type,
    subject: payload.subject,
    status: payload.status,
    tags: [],
    anti_mistake_action: "",
    ai_steps_cache: [],
    created_at: Date.now()
  };
  saveLatestQuestion(question);
  return question;
}

export async function saveDiagnosis(payload: SaveDiagnosisPayload): Promise<Question> {
  const response = await callCloudFunction<SaveDiagnosisResult, SaveDiagnosisPayload>({
    name: "saveDiagnosis",
    data: payload,
    allowMock: true
  });

  if (response.ok && response.data?.question) {
    saveLatestQuestion(response.data.question);
    return response.data.question;
  }

  const latest = getLatestQuestion();
  const question: Question = {
    ...(latest as Question),
    _id: payload.questionId || latest?._id || `mock-question-${Date.now()}`,
    tags: payload.tags,
    anti_mistake_action: payload.anti_mistake_action
  };
  saveLatestQuestion(question);
  return question;
}

export async function listQuestions(payload: ListQuestionsPayload = {}): Promise<Question[]> {
  const response = await callCloudFunction<ListQuestionsResult, ListQuestionsPayload>({
    name: "listQuestions",
    data: payload,
    allowMock: true
  });

  if (response.ok && response.data?.questions) {
    saveLocalQuestions(response.data.questions);
    return response.data.questions;
  }

  return filterLocalQuestions(payload);
}

function filterLocalQuestions(payload: ListQuestionsPayload): Question[] {
  const latest = getLatestQuestion();
  const base = latest ? [latest] : [];
  const seen = new Set<string>();
  return base
    .filter((question) => {
      if (seen.has(question._id)) {
        return false;
      }
      seen.add(question._id);
      return question.status !== 0;
    })
    .filter((question) => (payload.status && payload.status !== "all" ? question.status === payload.status : true))
    .filter((question) =>
      payload.question_type && payload.question_type !== "all" ? question.question_type === payload.question_type : true
    )
    .filter((question) => (payload.tag ? question.tags.includes(payload.tag) : true))
    .filter((question) => (payload.keyword ? question.ocr_content.includes(payload.keyword) : true));
}
