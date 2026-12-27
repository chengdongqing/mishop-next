import type { JsonObject, ListInput, ResourceSummary } from "./v1";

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

export interface CategoryListInput extends ListInput {
  parentId?: number;
}
export interface RelationListInput extends ListInput {
  categoryId?: number;
  type?: string;
}
export interface FontInput {
  name?: string;
  url?: string;
}
export interface PlanImageInput {
  name?: string;
  imageUrl?: string;
  type?: string;
}
export interface PlanImageListInput extends ListInput {
  type?: string;
}
