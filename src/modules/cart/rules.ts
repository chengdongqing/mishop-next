import Decimal from "decimal.js";
import { z } from "zod";

export const positiveId = z.number().int().positive();
export const skuDeletedIssue = "规格已失效，请移除";
export const skuAttributeChanged = "商品规格已变化，请删除后重新选择";
export const cartIdentityPending = "购物车身份尚未确认，请稍候";
export const skuAttributeRevision = z.number().int().positive().max(4294967295);
export const sameSkuAttributeRevision = (a?: number | null, b?: number | null) =>
  (a ?? 1) === (b ?? 1);
export const cartInput = z.object({
  skuId: positiveId,
  attributeRevision: skuAttributeRevision.optional(),
  quantity: z.number().int().positive().max(2147483647),
  checked: z.boolean().optional(),
  flashItemId: positiveId.nullish(),
  flashUnitPrice: z
    .string()
    .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
    .nullish(),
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
export const lineKey = z
  .string()
  .regex(/^(?:|[a-f0-9]{64})$/)
  .default("");
export const checkoutInput = z
  .array(
    cartInput.pick({ skuId: true, quantity: true, attributeRevision: true }).extend({
      id: positiveId,
      price: cartPrice,
      lineKey: lineKey.optional(),
      flashItemId: positiveId.nullish(),
    }),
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
        (previous.lineKey ?? "") === (item.lineKey ?? "") &&
        previous.quantity === item.quantity &&
        (previous.flashItemId ?? null) === (item.flashItemId ?? null) &&
        sameSkuAttributeRevision(previous.attributeRevision, item.attributeRevision) &&
        new Decimal(item.price).eq(previous.price)
      );
    })
  );
}
export class CartError extends Error {}

/** Sum across rows sharing a SKU, not across personalization identities. */
export function skuQuantities<T extends { skuId: number; quantity: number }>(lines: T[]) {
  const counts = new Map<number, number>();
  for (const line of lines) counts.set(line.skuId, (counts.get(line.skuId) ?? 0) + line.quantity);
  return counts;
}

/** Stable newest-first customer cart sequence, independent of SKU lock order. */
export function compareCartNewest(
  a: { id: number; createdAt?: Date | null },
  b: { id: number; createdAt?: Date | null },
) {
  return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0) || b.id - a.id;
}
