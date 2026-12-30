import type { CustomizationSnapshot } from "@/types/customization";
import type { Locale } from "@/types/common";
import type { LocalizedContentTranslations } from "@/i18n/localized-content";
export type ProductTranslations = LocalizedContentTranslations<"name" | "description">;
export type ProductNameTranslations = LocalizedContentTranslations<"name">;
export type DynamicTabTranslations = LocalizedContentTranslations<"label">;
/** Keys are original catalog identity strings; display labels are never SKU identity. */
export type ProductAttributeTranslations = Partial<
  Record<Locale, Record<string, { name?: string; values?: Record<string, string> }>>
>;
export interface Product {
  id: number;
  name: string;
  translations?: ProductTranslations | null;
  slug?: string | null;
  description?: string | null;
  pictureUrl: string;
  price: string;
  originalPrice?: string | null;
  hasMultipleSkus?: boolean;
  categoryId?: number;
  tags?: string[];
  staticDetails?: ProductDetailItem[];
}

export interface ProductDetailItem {
  name: string;
  translations?: ProductNameTranslations | null;
  children: string[];
}

/** Shared image groups selected by one canonical specification axis. */
export interface VariantMediaGroup {
  value: string;
  pictureUrl: string;
  gallery: string[];
}
export interface VariantMedia {
  axis: string;
  groups: VariantMediaGroup[];
}

export interface ProductSku {
  stocks: number;
  id: number;
  productId: number;
  name: string;
  translations?: ProductNameTranslations | null;
  displayName?: string;
  price: string;
  originalPrice?: string | null;
  limits?: number | null;
  pictureUrl: string;
  gallery: string[];
  attributes: SkuAttribute[];
  attributeRevision?: number;
  mediaOverride?: boolean;
}

export interface SkuAttribute {
  name: string;
  value: string;
}

export interface ProductCategory {
  id: number;
  name: string;
  pictureUrl?: string;
  children?: ProductCategory[];
}

export interface ProductLabel {
  id: number;
  categoryId: number;
  name: string;
  pictureUrl?: string;
}

export interface SearchProduct extends Product {
  pictureUrls: string[];
  availability: import("@/modules/products/discovery").Availability;
}

export interface DynamicProductTab {
  slug: string;
  label: string;
  pageId: number;
  translations?: DynamicTabTranslations | null;
}

export interface DetailProduct {
  pictureUrl: string;
  id: number;
  name: string;
  translations?: ProductTranslations | null;
  attributeTranslations?: ProductAttributeTranslations | null;
  variantMedia?: VariantMedia | null;
  slug?: string | null;
  description?: string | null;
  skus: ProductSku[];
  staticDetails: ProductDetailItem[] | null;
  detailMode?: "static" | "dynamic";
  detailTemplate?: string | null;
  dynamicTabs?: DynamicProductTab[];
}

export interface CartProduct {
  /** Guest display row only; server sync resolves its session-scoped draft. */
  guestCustomization?: true;
  lineKey?: string;
  customization?: CustomizationSnapshot | null;
  customizationPhotoIds?: string[];
  customizationEffectPreviewUrl?: string;
  customizationIssue?: string;
  printTestOnly?: true;
  printTestReason?: string;
  customizationFee?: string;
  baseUnitPrice?: string;
  attributeRevision?: number;
  attributeIssue?: string;
  /** Archived SKU remains visible but is no longer purchasable. */
  skuDeleted?: true;
  launchIssue?: string;
  flashItemId?: number | null;
  flashUnitPrice?: string | null;
  flashIssue?: string;
  flashTiming?: { endsAt: number; serverNow: number; receivedAt?: number };
  flashReprice?: { flashItemId: number | null; price: string };
  ordinaryPrice?: string;

  enabled?: boolean;
  stocks?: number;
  id?: number;
  productId: number;
  productSlug?: string | null;
  productName: string;
  fullName: string;
  skuId: number;
  skuName: string;
  pictureUrl: string;
  price: string;
  quantity: number;
  checked: boolean;
  subtotal?: string;
  limits?: number | null;
}

export type CartDisplayQuote = Pick<
  CartProduct,
  "price" | "flashItemId" | "flashUnitPrice" | "ordinaryPrice" | "flashIssue"
>;

export interface RecommendedProduct extends Omit<CartProduct, "id" | "quantity" | "checked"> {
  reviews: number;
  originalPrice?: string | null;
  requiresDetails?: boolean;
}
