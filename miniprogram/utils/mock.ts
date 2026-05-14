import type { EbbinghausStep, Question, ReviewLog, SocraticSteps } from "../types/schema";

export const demoQuestion: Question = {
  _id: "demo-question-001",
  openid: "demo-openid",
  image_url: "",
  ocr_content: "已知二次函数图像经过两个点，求参数范围。这里展示 OCR 后的题干摘要。",
  question_type: 3,
  subject: "math",
  status: 1,
  tags: ["知识盲区", "审题错误"],
  anti_mistake_action: "下次先圈出题干中的限制条件，再开始列式。",
  ai_steps_cache: [
    "先判断题目在考哪个核心模型，不进入计算。",
    "找到能把图像条件转换成代数条件的入口。",
    "特别检查参数范围、端点和隐含限制。"
  ],
  created_at: Date.now()
};

export const demoQuestions: Question[] = [
  demoQuestion,
  {
    ...demoQuestion,
    _id: "demo-question-002",
    ocr_content: "函数选择题，错在没有检查定义域限制。",
    question_type: 1,
    subject: "math",
    tags: ["条件遗漏"],
    anti_mistake_action: "先写定义域，再判断选项。"
  },
  {
    ...demoQuestion,
    _id: "demo-question-003",
    ocr_content: "数列填空题，错在把通项和前 n 项和混用。",
    question_type: 2,
    subject: "math",
    tags: ["模型混淆"],
    anti_mistake_action: "先标清楚题目问的是 an 还是 Sn。"
  }
];

export const demoSocraticSteps: SocraticSteps = {
  knowledge_point: "这题先识别它考的是函数图像条件和参数约束。",
  breakthrough: "把每一个图像信息翻译成一个代数条件，再看条件之间如何联立。",
  pitfall: "不要一上来代数计算，先确认参数范围、端点是否被题干排除。"
};

export const reviewSteps: EbbinghausStep[] = [1, 3, 7, 15];

export const demoReviewLogs: ReviewLog[] = reviewSteps.map((step, index) => ({
  _id: `review-${step}`,
  openid: "demo-openid",
  question_id: demoQuestion._id,
  scheduled_date: `2026-05-${12 + index}`,
  ebbinghaus_step: step,
  status: index === 0 ? "pending" : "failed",
  feynman_transcript: "",
  created_at: Date.now()
}));

export function sortQuestionsForPrint(questions: Question[]): Question[] {
  return [...questions].sort((a, b) => a.question_type - b.question_type);
}

export function typeLabel(questionType: Question["question_type"]): string {
  const map = {
    1: "选择题",
    2: "填空题",
    3: "解答题"
  };
  return map[questionType];
}
