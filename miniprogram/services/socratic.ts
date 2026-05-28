import type { QuestionOption, SocraticSteps, SubQuestion } from "../types/schema";
import { appConfig, hasCloudEnv } from "../config/index";
import { callCloudFunction } from "./cloud";

export interface SocraticStepItem {
  key: keyof SocraticSteps;
  title: string;
  content: string;
}

export const socraticStepMeta: Array<{ key: keyof SocraticSteps; title: string; label: string; buttonText: string }> = [
  { key: "knowledge_point", title: "考点定位", label: "01", buttonText: "揭晓考点定位" },
  { key: "breakthrough", title: "第一步切入", label: "02", buttonText: "揭晓第一步" },
  { key: "pitfall", title: "防错检查", label: "03", buttonText: "揭晓防错检查" }
];

export async function requestSocraticSteps(
  questionId: string,
  ocrContent: string,
  subQuestions: SubQuestion[] = [],
  options: QuestionOption[] = []
): Promise<SocraticSteps> {
  if (!hasCloudEnv() && appConfig.useMockWhenCloudUnavailable) {
    return createMockSteps();
  }

  const response = await callCloudFunction<
    SocraticSteps,
    { questionId: string; ocrContent: string; subQuestions: SubQuestion[]; options: QuestionOption[] }
  >({
    name: "aiSocratic",
    data: {
      questionId,
      ocrContent,
      subQuestions,
      options
    },
    allowMock: true
  });

  if (response.ok && response.data) {
    return response.data;
  }

  return createMockSteps();
}

function createMockSteps(): SocraticSteps {
  return {
    knowledge_point: "先判断这题考查的核心关系：数量关系、图形性质还是函数模型。",
    breakthrough: "第一步只做条件翻译，把题干信息改写成式子、图形标注或已知清单。",
    pitfall: "动笔前先检查隐藏限制，如定义域、单位、角度、端点或近似条件。"
  };
}
