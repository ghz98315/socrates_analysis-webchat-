import { appConfig } from "./config/index";

App<IAppOption>({
  globalData: {
    cloudReady: false
  },
  onLaunch() {
    if (wx.cloud) {
      const initOptions: { env?: string; traceUser: boolean } = {
        traceUser: true
      };
      if (appConfig.cloudEnvId) {
        initOptions.env = appConfig.cloudEnvId;
      }
      wx.cloud.init(initOptions);
      this.globalData.cloudReady = true;
    }
  }
});
