"use client";
import { createContext, type ReactNode } from "react";
import type { NativeCheckoutBlockReason } from "@/modules/customization/customization-checkout";

export type InlineNativeQuote = {
  baseUnit: string;
  feePerUnit: string;
  baseTotal: string;
  feeTotal: string;
  total: string;
  unitPrice: string;
};
export type InlineNativePurchase = {
  actionTarget: HTMLElement | null;
  favorite?: ReactNode;
  productId: number;
  skuId: number;
  revision: string;
  quantity: number;
  basePrice: string;
  quote: InlineNativeQuote | null;
  canBuy: boolean;
  checkoutReason?: NativeCheckoutBlockReason;
  estimate: number;
  signinHref?: string;
  onEstimate: (fee: number) => void;
  onQuote: (quote: InlineNativeQuote | null) => void;
  getPreviewSelection?: () => string | null;
};
export const InlineNativePurchaseContext = createContext<InlineNativePurchase | null>(null);
