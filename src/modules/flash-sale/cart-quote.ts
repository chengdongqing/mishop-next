import type { Database } from "@/infrastructure/database";
import type { CartProduct } from "@/types/product";
import { sql } from "drizzle-orm";
import Decimal from "decimal.js";

type Promotion = {
  id: number;
  skuId: number;
  price: string;
  enabled: number;
  active: number;
  ordinaryPrice: string;
  remaining: number;
  userRemaining: number | null;
  eligible: number;
  endsAt?: number;
  serverNow?: number;
};
const ended = "闪购活动未开始或已结束";
const changed = "闪购价格已变化，请重新确认";
const stock = "闪购活动库存不足";
const limit = "超出闪购限购数量";
export function applyCartQuote(product: CartProduct, active?: Promotion): CartProduct {
  if (product.lineKey || product.customization) return product;
  if (product.skuDeleted)
    return { ...product, flashIssue: undefined, flashTiming: undefined, flashReprice: undefined };
  const stored = product.flashItemId != null;
  if (!stored && !active) return product;
  const quotedPrice = stored ? product.flashUnitPrice : active?.price;
  const quotedId = stored ? product.flashItemId : Number(active?.id);
  const issue =
    !active ||
    Number(active.id) !== quotedId ||
    !Number(active.enabled) ||
    !Number(active.active) ||
    !Number(active.eligible)
      ? ended
      : !quotedPrice || !new Decimal(active.price).eq(quotedPrice)
        ? changed
        : product.quantity > Number(active.remaining)
          ? stock
          : product.quantity > 100 ||
              (active.userRemaining != null && product.quantity > Number(active.userRemaining))
            ? limit
            : undefined;
  const ordinaryPrice = active?.ordinaryPrice ?? product.ordinaryPrice ?? product.price;
  // Preserve the saved binding. Changed terms can be displayed but the line
  // remains uncheckoutable until a deliberate, server-validated acceptance.
  const termsChanged = stored && (issue === ended || issue === changed);
  const displayPrice = termsChanged
    ? (active?.price ?? ordinaryPrice)
    : (quotedPrice ?? product.price);
  const flashReprice = termsChanged
    ? { flashItemId: active ? Number(active.id) : null, price: displayPrice }
    : undefined;
  const flashTiming =
    !termsChanged && active?.endsAt && active.serverNow
      ? { endsAt: Number(active.endsAt), serverNow: Number(active.serverNow) }
      : undefined;
  return {
    ...product,
    flashItemId: quotedId,
    flashUnitPrice: quotedPrice,
    ordinaryPrice,
    price: displayPrice,
    flashIssue: issue,
    flashTiming,
    flashReprice,
    ...(product.subtotal !== undefined
      ? { subtotal: new Decimal(displayPrice).mul(product.quantity).toString() }
      : {}),
  };
}

/** Cart reads are live, batched by SKU; a persisted quote is never replaced by another promotion. */
export async function quoteCartProducts(db: Database, userId: number, products: CartProduct[]) {
  const skus = [
    ...new Set(
      products.filter((p) => !p.skuDeleted && !p.lineKey && !p.customization).map((p) => p.skuId),
    ),
  ];
  if (!skus.length) return products.map((p) => (p.skuDeleted ? applyCartQuote(p) : p));
  const bySku = new Map<number, Promotion>();
  // Bound statement size, no per-cart-line SQL. Only live canonical offers.
  for (let from = 0; from < skus.length; from += 500) {
    const [rows] = await db.execute(sql`
      SELECT i.id,i.sku_id AS skuId,i.price,k.price AS ordinaryPrice,s.enabled,1 AS active,1 AS eligible,
         TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.ends_at) DIV 1000 AS endsAt,
         TIMESTAMPDIFF(MICROSECOND,'1970-01-01',UTC_TIMESTAMP(3)) DIV 1000 AS serverNow,
         LEAST(i.capacity-i.reserved,k.stocks) AS remaining,
         CASE WHEN i.per_user_limit IS NULL THEN NULL ELSE GREATEST(0,i.per_user_limit-COALESCE((SELECT SUM(a.quantity)
           FROM flash_sale_allocations a WHERE a.item_id=i.id AND a.user_id=${userId} AND a.released_at IS NULL),0)) END AS userRemaining
      FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id
      JOIN product_skus k ON k.id=i.sku_id JOIN products p ON p.id=k.product_id
      LEFT JOIN product_customization_configs c ON c.product_id=p.id
      WHERE i.sku_id IN (${sql.join(skus.slice(from, from + 500), sql`,`)})
        AND s.enabled=1 AND s.starts_at<=UTC_TIMESTAMP(3) AND s.ends_at>UTC_TIMESTAMP(3) AND i.price<k.price
        AND p.enabled=1 AND k.deleted_at IS NULL AND c.published_revision IS NULL
        AND (p.launch_status IS NULL OR (p.launch_status='scheduled' AND p.launch_starts_at<=s.starts_at))
      ORDER BY s.starts_at,s.id,i.id`);
    for (const row of rows as unknown as Promotion[]) {
      const sku = Number(row.skuId);
      if (!bySku.has(sku)) bySku.set(sku, row);
    }
  }
  return products.map((p) => applyCartQuote(p, bySku.get(p.skuId)));
}
