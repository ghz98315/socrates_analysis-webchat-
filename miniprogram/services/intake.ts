import type { CropDraft } from "../types/intake";
import { uploadQuestionImage } from "./storage";

const draftKey = "intake.cropDraft";

export function saveCropDraft(draft: CropDraft): void {
  wx.setStorageSync(draftKey, draft);
}

export function getCropDraft(): CropDraft | null {
  return (wx.getStorageSync(draftKey) as CropDraft) || null;
}

export async function createCropDraft(originalPath: string, croppedPath: string): Promise<CropDraft> {
  const fileId = await uploadQuestionImage(croppedPath);
  const draft = {
    originalPath,
    croppedPath,
    fileId
  };
  saveCropDraft(draft);
  return draft;
}
