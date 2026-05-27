import type { LoginResult } from "../types/api";
import type { User } from "../types/schema";
import { callCloudFunction } from "./cloud";

const userStorageKey = "user.current";
let loginPromise: Promise<User> | null = null;

export const demoUser: User = {
  _id: "demo-user",
  openid: "demo-openid",
  credit_balance: 50,
  created_at: Date.now(),
  settings: {
    defaultSubject: "math"
  }
};

export async function login(): Promise<User> {
  if (loginPromise) {
    return loginPromise;
  }

  loginPromise = doLogin().finally(() => {
    loginPromise = null;
  });

  return loginPromise;
}

async function doLogin(): Promise<User> {
  const response = await callCloudFunction<LoginResult>({
    name: "login",
    allowMock: true
  });

  if (response.ok && response.data?.user) {
    wx.setStorageSync(userStorageKey, response.data.user);
    return response.data.user;
  }

  return demoUser;
}

export function getCachedUser(): User | null {
  return wx.getStorageSync(userStorageKey) || null;
}

export function silentLogin(): Promise<User> {
  return login();
}
