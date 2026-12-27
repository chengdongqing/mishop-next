/**
 * V1 public wire contracts. No React, database, or Next.js imports.
 * Complex editor documents retain their existing renderer format within a
 * versioned envelope; top-level resource fields are canonical and explicit.
 */
export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "TOO_MANY_REQUESTS"
  | "SERVICE_UNAVAILABLE";
export interface ApiIssue {
  field: string;
  message: string;
}
export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: ApiErrorCode;
        message: string;
        requestId: string;
        issues?: ApiIssue[];
      };
    };

export interface ListInput {
  page?: number;
  pageSize?: number;
  search?: string;
  sort?: string;
  direction?: "asc" | "desc";
}
export interface MusicSearchInput {
  search?: string;
  page?: number;
  pageSize?: number;
}
export interface ArtworkListInput extends ListInput {
  categoryId?: number;
  status?: "draft" | "active" | "needsUpdate";
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface ResourceSummary {
  id: number;
  name: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ArtworkDocumentV1 {
  version: 1;
  templates: JsonObject[];
  planConfig?: JsonObject;
  imagePool?: string[];
  simpleTemplates?: JsonObject[];
}
export interface ArtworkInput {
  name: string;
  categoryId: number;
  width: number;
  height: number;
  document: ArtworkDocumentV1;
  style?: string;
  type?: string;
  previewImageUrl?: string;
  thumbnailUrl?: string;
  previewImageData?: string;
  thumbnailData?: string;
}
export interface ArtworkSummary extends ResourceSummary {
  categoryId: number;
  width: number;
  height: number;
  style: string;
  type: string;
  status: "draft" | "active" | "needsUpdate";
  published: boolean;
  updateRequired: boolean;
  previewImageUrl: string | null;
  thumbnailUrl: string | null;
}
export interface ArtworkDetail extends ArtworkSummary {
  document: ArtworkDocumentV1;
  resources: JsonObject[];
}
export interface CategoryInput {
  name: string;
  parentId: number | null;
}
export interface CategoryDto extends ResourceSummary {
  parentId: number | null;
  children: CategoryDto[];
}

export interface ProductVariantInput {
  id?: number;
  optionValues: string[];
  price: string;
  stock: number;
}
export interface ProductInput {
  name: string;
  imageUrl: string;
  galleryUrls?: string[];
  price: string;
  stock: number;
  enabled?: boolean;
  description?: string;
  variantDimensions?: string[];
  variants?: ProductVariantInput[];
}
export interface ProductVariant extends ProductVariantInput {
  id: number;
  enabled: boolean;
  sku: string;
  optionIds: number[];
  imageUrl: string;
}
export interface ProductOptionGroup {
  id: number;
  name: string;
  imageUrl: string;
  sort: number;
  options: { id: number; name: string; imageUrl: string; sort: number }[];
}
export interface ProductDto extends ResourceSummary {
  imageUrl: string;
  galleryUrls: string[];
  price: string;
  stock: number;
  enabled: boolean;
  description: string;
  variantDimensions: string[];
  optionGroups: ProductOptionGroup[];
  variants: ProductVariant[];
  // A product without selectable variants may still have a persisted base SKU.
  baseVariant?: ProductVariant;
}

export interface CampaignPrintAreaInput {
  artworkId: number;
  id?: number;
  printId?: number | string;
  name?: string;
  width?: number;
  height?: number;
  sort?: number;
  skuIds?: number[];
}
export interface CampaignProductInput {
  productId: number;
  viewBackground?: string;
  viewImage?: string;
  mockups: JsonObject[];
  printAreas: CampaignPrintAreaInput[];
  variantArtworkConnectionEnabled?: boolean;
  variantArtworkConnections?: JsonObject[];
}
export interface CampaignSettings {
  previewButtonEnabled?: boolean;
  thumbnailPreviewEnabled?: boolean;
  previewImageQuality?: number;
  availableProductsTitle?: string;
  openByDrawer?: boolean;
}
export interface CampaignInput {
  name: string;
  products: CampaignProductInput[];
  settings?: CampaignSettings;
}
export interface CampaignSummary extends ResourceSummary {
  published: boolean;
  publicationCurrent: boolean;
  artworkNames: string[];
  primaryProductId: number | null;
}
export interface CampaignPrintArea extends CampaignPrintAreaInput {
  artworkName: string | null;
  artwork: ArtworkDetail | null;
}
export interface CampaignProduct extends Omit<CampaignProductInput, "printAreas"> {
  product: ProductDto | null;
  printAreas: CampaignPrintArea[];
}
export interface CampaignDetail extends CampaignSummary {
  settings: CampaignSettings;
  products: CampaignProduct[];
  templateVariantConnections?: JsonObject[];
  additionalProducts?: JsonObject[];
}

export type OrderStatus = "pending_review" | "ready" | "completed";
export interface OrderAnswer {
  layerId: number;
  layerType: string;
  layerTitle?: string;
  title?: string;
  value?: JsonObject;
}
export interface CustomizedDesign {
  artworkId: number;
  artworkName?: string;
  templateId?: number;
  templateName?: string;
  previewUrl: string;
  answers: OrderAnswer[];
}
export interface OrderCreateInput {
  requestId: string;
  campaignId: number;
  productId: number;
  skuId?: number;
  quantity: number;
  designs: CustomizedDesign[];
  previewUrl?: string;
}
export interface OrderCreated {
  id: number;
  number: string;
  status: OrderStatus;
  amount: string;
}
export interface OrderDetail extends OrderCreated {
  campaignId: number;
  productId: number;
  productName: string;
  skuId: number | null;
  variant: string;
  quantity: number;
  basePrice: string;
  fees: {
    label: string;
    amount: string;
    artworkId?: number;
    layerId?: number;
  }[];
  designs: CustomizedDesign[];
  previewUrl: string | null;
  createdAt: string | null;
}

export interface CatalogCampaign {
  id: number;
  name: string;
  products: {
    id: number;
    name: string;
    price: string;
    imageUrl: string;
    description: string;
    mockupUrls: string[];
    artworkIds: number[];
  }[];
}
