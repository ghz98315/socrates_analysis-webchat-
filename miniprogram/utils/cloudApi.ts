import type { FeynmanJudgeResult, Question, SocraticSteps } from "../types/schema";
import { callCloudFunction } from "../services/cloud";
import { checkContentSafety, type SecurityScene } from "../services/safety";
import { requestSocraticSteps as requestSteps } from "../services/socratic";

export async function runMsgSecCheck(content: string, scene: SecurityScene): Promise<void> {
  await checkContentSafety(content, scene);
}

export async function requestSocraticSteps(question: Question): Promise<SocraticSteps> {
  return requestSteps(question._id, question.ocr_content);
}

export async function judgeFeynman(question: Question, transcript: string): Promise<FeynmanJudgeResult> {
  await runMsgSecCheck(transcript, "asr_transcript");
  const response = await callCloudFunction<
    FeynmanJudgeResult,
    { questionId: string; ocrContent: string; transcript: string }
  >({
    name: "judgeFeynman",
    data: {
      questionId: question._id,
      ocrContent: question.ocr_content,
      transcript
    }
  });
  if (!response.ok || !response.data) {
    throw new Error(response.error?.message || "费曼裁判失败");
  }
  return response.data;
}
