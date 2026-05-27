App({
  globalData: {
    cloudReady: false,
    user: null,
    loginReady: null
  },

  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({
        env: "cloud1-d5ga1grol18340e23",
        traceUser: true
      });
      this.globalData.cloudReady = true;
      const cachedUser = wx.getStorageSync("user.current");
      if (cachedUser) {
        this.globalData.user = cachedUser;
      }
      this.globalData.loginReady = new Promise((resolve) => {
        wx.cloud.callFunction({
          name: "login",
          success: (res) => {
            const result = res.result || {};
            const user = result.ok && result.data ? result.data.user : null;
            if (user) {
              wx.setStorageSync("user.current", user);
              this.globalData.user = user;
            }
            resolve(this.globalData.user);
          },
          fail: (error) => {
            console.warn("silent login failed", JSON.stringify(error));
            resolve(this.globalData.user);
          }
        });
      });
    }
  }
});
