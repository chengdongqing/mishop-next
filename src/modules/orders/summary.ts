import Decimal from "decimal.js";
import type { CartCheckout } from "@/types/cart";

export function calcOrderSummary(
  products: readonly { price: string; quantity: number; ordinaryPrice?: string | null }[],
): CartCheckout["summary"] {
  let productsCount = 0;
  let productsAmount = new Decimal(0);
  let payableAmount = new Decimal(0);
  for (const { price, quantity, ordinaryPrice } of products) {
    const unitPrice = new Decimal(price);
    // A stale reference price must never reduce the actual line subtotal.
    const reference = Decimal.max(unitPrice, ordinaryPrice ?? price);
    productsCount += quantity;
    productsAmount = productsAmount.plus(reference.mul(quantity));
    payableAmount = payableAmount.plus(unitPrice.mul(quantity));
  }
  return {
    productsCount,
    productsAmount: productsAmount.toString(),
    discountAmount: productsAmount.minus(payableAmount).toString(),
    shippingFee: "0",
    payableAmount: payableAmount.toString(),
  };
}
