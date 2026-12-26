import type { CustomizationSnapshot } from "@/types/customization";
import { OrderStatus, PaymentMethod } from "@/enums/order";

export interface Order {
  id: number;
  orderNumber: string;
  productsCount: number;
  productsAmount: string;
  shippingFee: string;
  discountAmount: string;
  payableAmount: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  paymentMethod: PaymentMethod | null;
  paymentTime: Date | null;
  paymentOrderNumber: string | null;
  expressCompany: string | null;
  expressNumber: string | null;
  isReviewed: boolean;
  /** Read-only buyer UI eligibility hint; mutations recheck under the order lock. */
  afterSaleActive?: boolean;
  status: OrderStatus;
  createdAt: Date;
  items: OrderItem[];
}

export interface OrderItem {
  lineKey?: string;
  customization?: CustomizationSnapshot | null;
  customizationPhotoIds?: string[];
  customizationEffectPreviewUrl?: string;
  customizationFee?: string;
  printTestOnly?: true;
  printTestReason?: string;

  id: number;
  productId: number;
  productName: string;
  productSlug: string | null;
  skuId: number;
  skuName: string;
  skuAttributes?: import("@/types/product").SkuAttribute[] | null;
  pictureUrl: string;
  price: string;
  quantity: number;
  subtotal: string;
}
