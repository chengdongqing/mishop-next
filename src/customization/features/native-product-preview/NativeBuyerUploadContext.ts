"use client";
import { createContext } from "react";
import type { NativeUploadCrop } from "@pod/contracts/api/native-buyer-upload";
export type NativeBuyerImageRequest = {
  artworkId: number;
  templateId: number;
  layerId: number;
  file: File;
  crop?: NativeUploadCrop;
};
export const NativeBuyerUploadContext = createContext<{
  upload: (request: NativeBuyerImageRequest) => Promise<{ uploadId: string; previewUrl: string }>;
  pending: Set<symbol>;
} | null>(null);
