export interface CropPoint {
  id: "lt" | "rt" | "rb" | "lb";
  x: number;
  y: number;
}

export interface CropDraft {
  originalPath: string;
  croppedPath: string;
  fileId: string;
  figureImagePath?: string;
  figureImageUrl?: string;
  rotation?: number;
  isCropped?: boolean;
}
