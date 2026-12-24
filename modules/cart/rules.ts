import Decimal from "decimal.js";
import { z } from "zod";

export const positiveId = z.number().int().positive();
export const cartInput = z.object({
  skuId: positiveId,
  quantity: z.number().int().positive().max(2147483647),
  checked: z.boolean().optional(),
});
export const cartPatch = z
  .object({
    id: positiveId,
    quantity: cartInput.shape.quantity.optional(),
    checked: z.boolean().optional(),
  })
  .refine((p) => p.quantity !== undefined || p.checked !== undefined);
export function quantityError(quantity: number, sku: { stocks: number; limits: number | null }) {
  if (!cartInput.shape.quantity.safeParse(quantity).success) return "商品数量无效";
  if (sku.limits && quantity > sku.limits) return "商品加入购物车数量超过限购数";
  if (quantity > sku.stocks) return "商品库存不足";
}

export const cartPrice = z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/);
export const checkoutInput = z
  .array(
    cartInput.pick({ skuId: true, quantity: true }).extend({ id: positiveId, price: cartPrice }),
  )
  .min(1);
export type CheckoutLine = z.infer<typeof checkoutInput>[number];
export function matchesCheckout(current: CheckoutLine[], expected: CheckoutLine[]) {
  const byId = new Map(expected.map((item) => [item.id, item]));
  return (
    byId.size === expected.length &&
    current.length === expected.length &&
    current.every((item) => {
      const previous = byId.get(item.id);
      return (
        previous?.skuId === item.skuId &&
        previous.quantity === item.quantity &&
        new Decimal(item.price).eq(previous.price)
      );
    })
  );
}
export class CartError extends Error {}
