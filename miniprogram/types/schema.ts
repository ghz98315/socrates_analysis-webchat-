export type QuestionType = 1 | 2 | 3;
export type QuestionStatus = 0 | 1 | 2;
export type ReviewStatus = "pending" | "passed" | "failed";
export type EbbinghausStep = 1 | 3 | 7 | 15;
export type Subject = "math";

export interface UserSettings {
  defaultSubject?: string;
}

export interface User {
  _id: string;
  openid: string;
  credit_balance: number;
  created_at: number;
  settings: UserSettings;
}

export interface Question {
  _id: string;
  openid: string;
  image_url: string;
  figure_image_url?: string;
  ocr_content: string;
  sub_questions?: SubQuestion[];
  options?: QuestionOption[];
  question_type: QuestionType;
  subject: Subject;
  status: QuestionStatus;
  tags: string[];
  anti_mistake_action: string;
  ai_steps_cache: string[];
  created_at: number;
}

export interface SubQuestion {
  label: string;
  content: string;
}

export interface QuestionOption {
  label: string;
  content: string;
}

export interface ReviewLog {
  _id: string;
  openid: string;
  question_id: string;
  scheduled_date: string;
  ebbinghaus_step: EbbinghausStep;
  status: ReviewStatus;
  feynman_transcript: string;
  created_at: number;
}

export interface SocraticSteps {
  knowledge_point: string;
  breakthrough: string;
  pitfall: string;
}

export interface FeynmanJudgeResult {
  is_passed: boolean;
  feedback: string;
}

export interface JudgeFeynmanPayload {
  questionId: string;
  ocrContent: string;
  subQuestions?: SubQuestion[];
  transcript: string;
}

export interface UpdateReviewResultPayload {
  reviewLogId: string;
  questionId: string;
  is_passed: boolean;
  feynman_transcript: string;
}

export interface UpdateReviewResult {
  log: ReviewLog;
  nextLog?: ReviewLog;
  question_status?: QuestionStatus;
}

export interface ListQuestionsPayload {
  keyword?: string;
  status?: 1 | 2 | "all";
  question_type?: QuestionType | "all";
  tag?: string;
}

export interface ListQuestionsResult {
  questions: Question[];
}

export type PdfKind = "blank" | "answer";

export interface BuildPrintPreviewPayload {
  questionIds: string[];
}

export interface BuildPrintPreviewResult {
  questions: Question[];
}

export interface GeneratePdfPayload {
  questionIds: string[];
  kind: PdfKind;
}

export interface GeneratePdfResult {
  fileId: string;
  kind: PdfKind;
}

export interface OcrQuestionResult {
  ocr_content: string;
  question_type: QuestionType;
  subject: Subject;
  confidence: number;
  provider: "tencent" | "aliyun" | "mock";
  needs_llm_review: boolean;
}

export interface UploadQuestionPayload {
  image_url: string;
  figure_image_url?: string;
  ocr_content: string;
  sub_questions?: SubQuestion[];
  options?: QuestionOption[];
  question_type: QuestionType;
  subject: Subject;
  status: QuestionStatus;
}

export interface UploadQuestionResult {
  question: Question;
}

export interface SaveDiagnosisPayload {
  questionId: string;
  tags: string[];
  anti_mistake_action: string;
}

export interface SaveDiagnosisResult {
  question: Question;
}

export interface CreateReviewLogsPayload {
  questionId: string;
}

export interface CreateReviewLogsResult {
  logs: ReviewLog[];
}

export interface ListReviewLogsPayload {
  status?: ReviewStatus | "all";
  questionId?: string;
}

export interface ListReviewLogsResult {
  logs: ReviewLog[];
}

export interface ReviewProgressStat {
  step: EbbinghausStep;
  done: number;
  total: number;
  percent: number;
}

export interface ReviewOverview {
  todayCount: number;
  reviewStats: ReviewProgressStat[];
  todayQuestions: Question[];
}
