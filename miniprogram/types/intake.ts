export interface CropPoint {
  id: "lt" | "rt" | "rb" | "lb";
  x: number;
  y: number;
}

export interface CropDraft {
  originalPath: string;
  croppedPath: string;
  fileId: string;
  rotation?: number;
  isCropped?: boolean;
}
