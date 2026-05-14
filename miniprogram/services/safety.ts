import { callCloudFunction } from "./cloud";

export type SecurityScene = "manual_input" | "asr_transcript" | "ai_display";

export async function checkContentSafety(content: string, scene: SecurityScene): Promise<boolean> {
  const text = content.trim();
  if (!text) {
    return true;
  }

  const response = await callCloudFunction<null, { content: string; scene: SecurityScene }>({
    name: "contentSafety",
    data: {
      content: text,
      scene
    }
  });

  return response.ok;
}
