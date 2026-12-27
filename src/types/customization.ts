/** Immutable POD selection stored with a cart/order line. */
export interface CustomizationSnapshot {
  version: 1;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  selections: Record<string, string>;
  display: Array<{ label: string; value: string }>;
  /** Validated immutable production projection, never browser-supplied raw state. */
  production?: Record<string, unknown>;
}
export interface CustomizationRequest {
  productId: number;
  skuId: number;
  revision: string;
  selections: Record<string, string>;
}
export interface CustomizationLine {
  lineKey: string;
  snapshot: CustomizationSnapshot;
}
