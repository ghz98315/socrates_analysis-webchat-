App({
  globalData: {
    cloudReady: false
  },

  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({
        env: "cloud1-d5ga1grol18340e23",
        traceUser: true
      });
      this.globalData.cloudReady = true;
    }
  }
});
