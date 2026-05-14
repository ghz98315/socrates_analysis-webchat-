import { appConfig, hasCloudEnv } from "../config/index";

export async function uploadQuestionImage(filePath: string): Promise<string> {
  if (!wx.cloud || (!hasCloudEnv() && appConfig.useMockWhenCloudUnavailable)) {
    return `mock-cloud://${Date.now()}/question-image.jpg`;
  }

  const cloudPath = `questions/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const result = await wx.cloud.uploadFile({
    cloudPath,
    filePath
  });

  return result.fileID;
}
