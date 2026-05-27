interface IAppOption {
  globalData: {
    cloudReady: boolean;
    user?: import("./schema").User;
    loginReady?: Promise<import("./schema").User>;
  };
}
