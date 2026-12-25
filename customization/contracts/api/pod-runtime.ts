import type { CampaignDetail, JsonObject } from "./v1";

/** File-only, preview-safe reuse of the native POD buyer runtime. A digest
 * proves artifact integrity, not seller identity or checkout authorization. */
export const POD_RUNTIME_KIND = "shoppaas.pod.runtime" as const;
export const POD_RUNTIME_VERSION = 1 as const;
export type RuntimeAssetMime =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "font/woff"
  | "font/woff2"
  | "font/ttf"
  | "font/otf";
export interface RuntimeAsset {
  source: string;
  /** Operator-approved content-addressed file, not a URL. */
  file: string;
  sha256: string;
  mime: RuntimeAssetMime;
  bytes: number;
}
export interface PodRuntimeArtifact {
  kind: typeof POD_RUNTIME_KIND;
  version: typeof POD_RUNTIME_VERSION;
  profile: "native-preview";
  campaignId: number;
  podProductId: number;
  designRevision: string;
  campaign: CampaignDetail;
  assets: RuntimeAsset[];
}
export interface RuntimeAnswer {
  layerId: number;
  layerType: string;
  value?: JsonObject;
}
export interface RuntimeDesignSelection {
  artworkId: number;
  templateId: number;
  answers: RuntimeAnswer[];
}
export interface RuntimeSelection {
  version: 1;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  podSkuId?: number;
  designs: RuntimeDesignSelection[];
}
export interface RuntimeValidation {
  ok: true;
  previewOnly: true;
  /** Server-recomputed layer visibility; never a fulfillment certificate. */
  designs: {
    artworkId: number;
    templateId: number;
    activeFormLayerIds: number[];
    visibleCanvasLayerIds: number[];
  }[];
}
