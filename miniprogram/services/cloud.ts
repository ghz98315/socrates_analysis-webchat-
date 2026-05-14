import { appConfig, hasCloudEnv } from "../config/index";
import type { ApiResponse } from "../types/api";
import { createApiError, normalizeCloudError } from "../utils/errors";

interface CallOptions<TPayload> {
  name: string;
  data?: TPayload;
  allowMock?: boolean;
}

export async function callCloudFunction<TResult, TPayload = Record<string, unknown>>(
  options: CallOptions<TPayload>
): Promise<ApiResponse<TResult>> {
  if (!wx.cloud || (!hasCloudEnv() && !appConfig.useMockWhenCloudUnavailable && !options.allowMock)) {
    return {
      ok: false,
      error: createApiError("CLOUD_UNAVAILABLE")
    };
  }

  try {
    const response = await wx.cloud.callFunction({
      name: options.name,
      data: options.data || {}
    });
    const result = response.result as ApiResponse<TResult> | TResult;
    if (result && typeof result === "object" && "ok" in result) {
      return result as ApiResponse<TResult>;
    }
    return {
      ok: true,
      data: result as TResult
    };
  } catch (error) {
    return {
      ok: false,
      error: normalizeCloudError(error)
    };
  }
}
