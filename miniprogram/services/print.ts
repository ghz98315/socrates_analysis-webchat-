import type {
  BuildPrintPreviewPayload,
  BuildPrintPreviewResult,
  GeneratePdfPayload,
  GeneratePdfResult,
  PdfKind,
  Question
} from "../types/schema";
import { callCloudFunction } from "./cloud";
import { getPrintCart } from "./question";

export function sortQuestionsForPrint(questions: Question[]): Question[] {
  return [...questions].sort((a, b) => a.question_type - b.question_type);
}

export async function buildPrintPreview(questionIds: string[]): Promise<Question[]> {
  const response = await callCloudFunction<BuildPrintPreviewResult, BuildPrintPreviewPayload>({
    name: "buildPrintPreview",
    data: { questionIds },
    allowMock: true
  });

  if (response.ok && response.data?.questions) {
    return response.data.questions;
  }

  return sortQuestionsForPrint(getPrintCart().filter((question) => questionIds.includes(question._id)));
}

export async function generatePdf(questionIds: string[], kind: PdfKind): Promise<GeneratePdfResult> {
  const response = await callCloudFunction<GeneratePdfResult, GeneratePdfPayload>({
    name: "generatePdf",
    data: { questionIds, kind },
    allowMock: true
  });

  if (response.ok && response.data?.fileId) {
    return response.data;
  }

  return {
    fileId: `mock-cloud://${Date.now()}/${kind}-paper.pdf`,
    kind
  };
}
