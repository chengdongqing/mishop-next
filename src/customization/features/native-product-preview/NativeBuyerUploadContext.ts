"use client";
import { createContext } from "react";
import type { createShopT } from "@/i18n/shop/messages";
import type { NativeUploadCrop } from "@pod/contracts/api/native-buyer-upload";
export type NativeBuyerImageRequest = {
  artworkId: number;
  templateId: number;
  layerId: number;
  file: File;
  crop?: NativeUploadCrop;
};
export function buyerUploadLabels(t: ReturnType<typeof createShopT>) {
  return {
    choose: t("shop.buyerUploadChoose"),
    replace: t("shop.buyerUploadReplace"),
    remove: t("shop.buyerUploadRemove"),
    reposition: t("shop.buyerUploadReposition"),
    recrop: t("shop.buyerUploadRecrop"),
    hint: t("shop.buyerUploadHint"),
    format: t("shop.buyerUploadFormat"),
    size: t("shop.buyerUploadSize"),
    minimum: t("shop.buyerUploadMinimum"),
    design: t("shop.buyerUploadDesign"),
    storage: t("shop.buyerUploadStorage"),
  };
}
export const NativeBuyerUploadContext = createContext<{
  upload: (request: NativeBuyerImageRequest) => Promise<{ uploadId: string; previewUrl: string }>;
  pending: Set<symbol>;
  labels?: ReturnType<typeof buyerUploadLabels>;
} | null>(null);
