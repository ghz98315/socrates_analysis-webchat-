export const appConfig = {
  cloudEnvId: "cloud1-d5ga1grol18340e23",
  useMockWhenCloudUnavailable: true,
  defaultSubject: "math",
  initialAiCredit: 50
};

export function hasCloudEnv(): boolean {
  return Boolean(appConfig.cloudEnvId);
}
