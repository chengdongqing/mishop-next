import type { JsonObject, ResourceSummary } from "./v1";

/** Resource options retain the existing renderer's versioned details. The
 * administrative identity and lifecycle metadata use canonical V1 fields. */
export interface ResourceRecord extends ResourceSummary {
  formatVersion: 1;
  details: JsonObject;
}
export interface CategoryInput {
  name?: string;
  parentId?: number | null;
  displayType?: string;
  thumbnailUrl?: string;
  thumbnail?: string;
  childrenDisplayType?: string;
  settings?: JsonObject;
}
export interface ResourceRelationInput {
  name?: string;
  categoryId?: number;
  type?: string;
  position?: number;
  details?: JsonObject;
}
export interface AssetResult {
  key: string;
  name: string;
  url: string;
  originalUrl?: string;
}
