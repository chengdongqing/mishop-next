import type { CustomizationSnapshot } from "@/types/customization";
export interface Product {
  id: number;
  name: string;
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
  children: string[];
}

export interface ProductSku {
  stocks: number;
  id: number;
  productId: number;
  name: string;
  price: string;
  originalPrice?: string | null;
  limits?: number | null;
  pictureUrl: string;
  gallery: string[];
  attributes: SkuAttribute[];
  attributeRevision?: number;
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

export interface DetailProduct {
  pictureUrl: string;
  id: number;
  name: string;
  slug?: string | null;
  description?: string | null;
  skus: ProductSku[];
  staticDetails: ProductDetailItem[] | null;
  detailMode?: "static" | "dynamic";
  detailTemplate?: string | null;
}

export interface CartProduct {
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
