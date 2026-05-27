import { appConfig } from "./config/index";
import { getCachedUser, silentLogin } from "./services/user";

App<IAppOption>({
  globalData: {
    cloudReady: false,
    user: undefined,
    loginReady: undefined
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
      const cachedUser = getCachedUser();
      if (cachedUser) {
        this.globalData.user = cachedUser;
      }
      this.globalData.loginReady = silentLogin()
        .then((user) => {
          this.globalData.user = user;
          return user;
        })
        .catch((error) => {
          console.warn("silent login failed", JSON.stringify(error));
          return this.globalData.user;
        }) as Promise<import("./types/schema").User>;
    }
  }
});
