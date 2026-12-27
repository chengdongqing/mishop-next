import type { Transaction } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import Decimal from "decimal.js";
import { CartError } from "@/modules/cart/rules";

export type FlashQuote = { flashItemId: number; flashUnitPrice: string };
type OfferRow = {
  id: number;
  sku_id: number;
  price: string;
  capacity: number;
  reserved: number;
  per_user_limit: number | null;
  session_id: number;
};
export type LockedFlash = FlashQuote & { skuId: number; ordinaryPrice: string; quantity: number };
const asRows = <T>(rows: unknown) => rows as T[];

/** The caller has already locked the SKU and checked product/launch/native/physical-stock gates.
 * Canonical choice matches the public SKU read (earliest active start, then session/item ID).
 * A quoted line never changes promotion, price or quantity silently. This acquires locks, but
 * does not reserve stock when used by cart writes. */
export async function lockFlashQuote(
  tx: Transaction,
  userId: number,
  sku: { id: number; price: string },
  quantity: number,
  expected?: FlashQuote | null,
  chooseActive = true,
): Promise<LockedFlash | null> {
  if (!expected && !chooseActive) return null;
  // All candidate mutations (configuration and reservation) also take SKU update locks first.
  // Shared catalog locks avoid serializing separate SKUs in one session; the prior SKU
  // update lock (in an order transaction) exclusively sequences its quota mutation.
  // Ask the DB clock again after the catalog locks have been acquired.
  const [rows] = await tx.execute(sql`
    SELECT i.id,i.sku_id,i.price,i.capacity,i.reserved,i.per_user_limit,i.session_id
    FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id
    WHERE i.sku_id=${sku.id} AND s.enabled=1
      AND s.starts_at<=UTC_TIMESTAMP(3) AND s.ends_at>UTC_TIMESTAMP(3)
      AND i.price<${sku.price} AND i.price>0
    ORDER BY s.starts_at,s.id,i.id LIMIT 1 FOR SHARE`);
  const offer = asRows<OfferRow>(rows)[0];
  if (!offer) {
    if (expected) throw new CartError("闪购活动未开始或已结束");
    return null;
  }
  if (expected && Number(offer.id) !== expected.flashItemId)
    throw new CartError("闪购活动未开始或已结束");
  const [clock] = await tx.execute(sql`
    SELECT (enabled=1 AND starts_at<=UTC_TIMESTAMP(3) AND ends_at>UTC_TIMESTAMP(3)) active
    FROM flash_sale_sessions WHERE id=${offer.session_id} FOR SHARE`);
  if (!Number(asRows<{ active: number }>(clock)[0]?.active)) {
    if (expected) throw new CartError("闪购活动未开始或已结束");
    return null;
  }
  if (
    (expected && !new Decimal(offer.price).eq(expected.flashUnitPrice)) ||
    new Decimal(offer.price).gte(sku.price)
  )
    throw new CartError("闪购价格已变化，请重新确认");
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 100)
    throw new CartError("超出闪购限购数量");
  if (Number(offer.capacity) - Number(offer.reserved) < quantity)
    throw new CartError("闪购活动库存不足");
  const [owned] = await tx.execute(sql`
    SELECT quantity FROM flash_sale_allocations
    WHERE item_id=${offer.id} AND user_id=${userId} AND released_at IS NULL FOR SHARE`);
  const used = asRows<{ quantity: number }>(owned).reduce((n, row) => n + Number(row.quantity), 0);
  if (offer.per_user_limit !== null && used + quantity > Number(offer.per_user_limit))
    throw new CartError("超出闪购限购数量");
  return {
    flashItemId: Number(offer.id),
    flashUnitPrice: new Decimal(offer.price).toFixed(2),
    skuId: sku.id,
    ordinaryPrice: new Decimal(sku.price).toFixed(2),
    quantity,
  };
}
/** Transfer quota to the order exactly once while the caller still holds the quote's locks. */
export async function reserveFlashQuote(tx: Transaction, quote: LockedFlash) {
  const [changed] = await tx.execute(sql`
    UPDATE flash_sale_items i SET i.reserved=i.reserved+${quote.quantity}
    WHERE i.id=${quote.flashItemId} AND i.capacity-i.reserved>=${quote.quantity}
      AND i.price=${quote.flashUnitPrice}
      AND EXISTS (SELECT 1 FROM flash_sale_sessions s WHERE s.id=i.session_id AND s.enabled=1
        AND s.starts_at<=UTC_TIMESTAMP(3) AND s.ends_at>UTC_TIMESTAMP(3))`);
  if ((changed as unknown as { affectedRows: number }).affectedRows !== 1)
    throw new CartError("闪购活动未开始或已结束");
}
export async function persistFlashAllocation(
  tx: Transaction,
  userId: number,
  orderId: number,
  quote: LockedFlash,
  requestKey: string,
  requestDigest: string,
) {
  const [write] = await tx.execute(sql`
    INSERT INTO flash_sale_allocations(order_id,item_id,user_id,request_key,request_digest,quantity,activity_title,sku_id,unit_price,ordinary_price,activity_starts_at,activity_ends_at)
    SELECT ${orderId},i.id,${userId},${requestKey},${requestDigest},${quote.quantity},s.title,${quote.skuId},${quote.flashUnitPrice},${quote.ordinaryPrice},s.starts_at,s.ends_at
    FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id WHERE i.id=${quote.flashItemId}`);
  if ((write as unknown as { affectedRows: number }).affectedRows !== 1)
    throw new Error("Flash allocation snapshot write failed");
}
