import type { CartProduct } from "@/types/product";
import type { CheckoutLine } from "./rules";

export const expiredCheckout = "闪购优惠已结束或不可用，请返回购物车确认最新价格";
export const changedCheckout = "闪购价格已变化，请返回购物车确认最新价格";
export function checkoutFailureMessage(message: string) {
  if (message === "闪购活动未开始或已结束") return expiredCheckout;
  if (message === "闪购价格已变化，请重新确认") return changedCheckout;
  return message;
}
export function needsCartReconfirmation(message: string) {
  return message === expiredCheckout || message === changedCheckout;
}
/** Diagnose only the expected, still-selected, own server cart line. Do not
 * mistake an unrelated unavailable SKU, changed selection, or browser input
 * for an expired promotion. This is a feedback read, never an order approval. */
export function checkoutPromotionFailure(products: CartProduct[], expected: CheckoutLine[]) {
  for (const line of expected) {
    if (!line.flashItemId) continue;
    const product = products.find(
      (p) =>
        p.id === line.id &&
        p.skuId === line.skuId &&
        p.checked &&
        p.quantity === line.quantity &&
        p.flashItemId === line.flashItemId,
    );
    if (
      !product ||
      product.enabled === false ||
      product.launchIssue ||
      product.attributeIssue ||
      product.customizationIssue
    )
      continue;
    if (product.flashIssue) return checkoutFailureMessage(product.flashIssue);
  }
  return undefined;
}

/** Buyer-safe diagnostics refer only to rows from the authenticated, checked cart. */
export type CheckoutIssue = {
  lineId?: number;
  productName?: string;
  skuName?: string;
  skuId?: number;
  reason: string;
};
export type CheckoutRead =
  | { ok: true; data: import("@/types/cart").CartCheckout }
  | { ok: false; issues: CheckoutIssue[] };
export function checkoutRowIssue(
  product: Pick<CartProduct, "id" | "productName" | "skuName" | "skuId">,
  reason: string,
): CheckoutIssue {
  return {
    lineId: product.id,
    productName: product.productName,
    skuName: product.skuName,
    skuId: product.skuId,
    reason,
  };
}
