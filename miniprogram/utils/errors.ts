import type { ApiError, ErrorCode } from "../types/api";

const errorMessages: Record<ErrorCode, string> = {
  CLOUD_UNAVAILABLE: "云环境暂未配置",
  UNAUTHORIZED: "请先完成登录",
  VALIDATION_ERROR: "提交内容不完整",
  CONTENT_REJECTED: "这段内容暂时不能展示，请调整后再试",
  INSUFFICIENT_CREDIT: "免费 AI 次数已用完",
  NOT_FOUND: "数据不存在",
  SERVER_ERROR: "服务暂时不可用，请稍后重试"
};

export function createApiError(code: ErrorCode, detail?: unknown): ApiError {
  return {
    code,
    message: errorMessages[code],
    detail
  };
}

export function normalizeCloudError(error: unknown): ApiError {
  const maybeError = error as { errMsg?: string; code?: ErrorCode; message?: string };
  if (maybeError?.code && errorMessages[maybeError.code]) {
    return {
      code: maybeError.code,
      message: maybeError.message || errorMessages[maybeError.code],
      detail: error
    };
  }

  return {
    code: "SERVER_ERROR",
    message: maybeError?.errMsg || maybeError?.message || errorMessages.SERVER_ERROR,
    detail: error
  };
}
