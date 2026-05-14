import type { SocraticSteps } from "../types/schema";
import { appConfig, hasCloudEnv } from "../config/index";
import { callCloudFunction } from "./cloud";

export interface SocraticStepItem {
  key: keyof SocraticSteps;
  title: string;
  content: string;
}

export const socraticStepMeta: Array<{ key: keyof SocraticSteps; title: string; buttonText: string }> = [
  { key: "knowledge_point", title: "知识点探测", buttonText: "揭晓知识点" },
  { key: "breakthrough", title: "突破口密码", buttonText: "揭晓突破口" },
  { key: "pitfall", title: "避坑指南", buttonText: "揭晓避坑指南" }
];

export async function requestSocraticSteps(questionId: string, ocrContent: string): Promise<SocraticSteps> {
  if (!hasCloudEnv() && appConfig.useMockWhenCloudUnavailable) {
    return createMockSteps();
  }

  const response = await callCloudFunction<SocraticSteps, { questionId: string; ocrContent: string }>({
    name: "aiSocratic",
    data: {
      questionId,
      ocrContent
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
    knowledge_point: "先判断这题考的是哪个数学模型，不进入计算。",
    breakthrough: "把题干条件转换成方程或不等式，再观察限制条件。",
    pitfall: "特别检查定义域、端点和题目隐藏条件。"
  };
}
