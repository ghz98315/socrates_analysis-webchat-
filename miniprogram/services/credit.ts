import type { DeductAiCreditResult } from "../types/api";
import { callCloudFunction } from "./cloud";

export async function deductAiCredit(reason: string): Promise<number | null> {
  const response = await callCloudFunction<DeductAiCreditResult, { reason: string }>({
    name: "deductAiCredit",
    data: {
      reason
    }
  });

  if (!response.ok || !response.data) {
    return null;
  }

  return response.data.credit_balance;
}
