import type { LoginResult } from "../types/api";
import type { User } from "../types/schema";
import { callCloudFunction } from "./cloud";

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
  const response = await callCloudFunction<LoginResult>({
    name: "login",
    allowMock: true
  });

  if (response.ok && response.data?.user) {
    return response.data.user;
  }

  return demoUser;
}
