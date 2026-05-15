import type { Question } from "../types/schema";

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
