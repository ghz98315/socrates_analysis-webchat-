export type ErrorCode =
  | "CLOUD_UNAVAILABLE"
  | "UNAUTHORIZED"
  | "VALIDATION_ERROR"
  | "CONTENT_REJECTED"
  | "INSUFFICIENT_CREDIT"
  | "NOT_FOUND"
  | "SERVER_ERROR";

export interface ApiError {
  code: ErrorCode;
  message: string;
  detail?: unknown;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: ApiError;
}

export interface LoginResult {
  user: import("./schema").User;
}

export interface DeductAiCreditResult {
  credit_balance: number;
}
