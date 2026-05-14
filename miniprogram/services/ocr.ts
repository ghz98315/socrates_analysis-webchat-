import type { OcrQuestionResult, QuestionType } from "../types/schema";
import { callCloudFunction } from "./cloud";

export const questionTypeOptions: Array<{ label: string; value: QuestionType }> = [
  { label: "选择题", value: 1 },
  { label: "填空题", value: 2 },
  { label: "解答题", value: 3 }
];

export function questionTypeLabel(questionType: QuestionType): string {
  return questionTypeOptions.find((option) => option.value === questionType)?.label || "解答题";
}

export async function recognizeQuestion(fileId: string): Promise<OcrQuestionResult> {
  const response = await callCloudFunction<OcrQuestionResult, { fileId: string; subject: "math" }>({
    name: "ocrQuestion",
    data: {
      fileId,
      subject: "math"
    },
    allowMock: true
  });

  if (response.ok && response.data) {
    return response.data;
  }

  return {
    ocr_content: "已知函数 f(x)=ax^2+bx+c 的图像经过两点，求参数范围。（OCR 示例文本）",
    question_type: 3,
    subject: "math",
    confidence: 0.72,
    provider: "mock",
    needs_llm_review: true
  };
}
