import { localizedContent, normalizeLocalizedContentTranslations } from "@/i18n/localized-content";
import type { Database } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import { isMissingFlashTable } from "./policy";
export type FlashOffer = {
  id: number;
  sessionId: number;
  title: string;
  skuId: number;
  productId: number;
  name: string;
  skuName: string;
  description: string | null;
  pictureUrl: string;
  price: string;
  ordinaryPrice: string;
  remaining: number;
  perUserLimit: number | null;
  attributeRevision: number;
  startsAt: number;
  endsAt: number;
  serverNow: number;
};
const projection = sql`SELECT i.id,i.session_id AS sessionId,s.title,s.translations AS titleTranslations,i.sku_id AS skuId,p.id AS productId,p.name,p.translations AS productTranslations,k.name AS skuName,k.translations AS skuTranslations,p.description,k.picture_url AS pictureUrl,i.price,k.price AS ordinaryPrice,LEAST(i.capacity-i.reserved,k.stocks) AS remaining,i.per_user_limit AS perUserLimit,k.attribute_revision AS attributeRevision,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.starts_at) DIV 1000 AS startsAt,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.ends_at) DIV 1000 AS endsAt,TIMESTAMPDIFF(MICROSECOND,'1970-01-01',UTC_TIMESTAMP(3)) DIV 1000 AS serverNow FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id JOIN product_skus k ON k.id=i.sku_id JOIN products p ON p.id=k.product_id LEFT JOIN product_customization_configs c ON c.product_id=p.id WHERE s.enabled=1 AND p.enabled=1 AND k.deleted_at IS NULL AND c.published_revision IS NULL AND i.price<k.price AND (p.launch_status IS NULL OR (p.launch_status='scheduled' AND p.launch_starts_at<=s.starts_at))`;
type RawOffer = FlashOffer & {
  titleTranslations?: unknown;
  productTranslations?: unknown;
  skuTranslations?: unknown;
};
const translations = (raw: unknown) =>
  normalizeLocalizedContentTranslations(typeof raw === "string" ? JSON.parse(raw) : raw);
function normalize(raw: RawOffer, locale: string): FlashOffer {
  const { titleTranslations, productTranslations, skuTranslations, ...row } = raw;
  const productText = translations(productTranslations);
  const description = localizedContent(row.description, productText, "description", locale);
  return {
    ...row,
    title: localizedContent(row.title, translations(titleTranslations), "title", locale),
    name: localizedContent(row.name, productText, "name", locale),
    skuName: localizedContent(row.skuName, translations(skuTranslations), "name", locale),
    description: row.description === null && !description ? null : description,
    id: Number(row.id),
    sessionId: Number(row.sessionId),
    skuId: Number(row.skuId),
    productId: Number(row.productId),
    startsAt: Number(row.startsAt),
    endsAt: Number(row.endsAt),
    serverNow: Number(row.serverNow),
    remaining: Math.max(0, Number(row.remaining)),
    attributeRevision: Number(row.attributeRevision),
    perUserLimit: row.perUserLimit === null ? null : Number(row.perUserLimit),
  };
}
/** One bounded homepage query, all simultaneous active events rather than a
 * LIMIT applied to the first event's items. If none are active, only the
 * earliest valid upcoming session is returned. Each event allows at most
 * 100 SKU rows administratively; expose up to 20 concurrent event selectors. */
export function homeFlashQuery() {
  return sql`
    WITH eligible AS (${projection} AND s.ends_at>UTC_TIMESTAMP(3)),
    event_times AS (
      SELECT DISTINCT sessionId,startsAt,serverNow FROM eligible
    ),
    ranked_events AS (
      SELECT sessionId,startsAt,serverNow,
        ROW_NUMBER() OVER(ORDER BY startsAt,sessionId) eventRank
      FROM event_times
    )
    SELECT e.* FROM eligible e JOIN ranked_events r ON e.sessionId=r.sessionId
    WHERE r.eventRank<=20 AND (r.startsAt<=r.serverNow OR r.eventRank=1)
    ORDER BY e.startsAt,e.sessionId,e.id`;
}
export async function readFlashOffers(
  db: Database,
  filter?: { skuId: number } | { itemId: number } | { productId: number },
  locale = "zh-CN",
): Promise<FlashOffer[]> {
  try {
    if (!filter) {
      const [rows] = await db.execute(homeFlashQuery());
      return (rows as unknown as RawOffer[]).map((row) => normalize(row, locale));
    }
    const where =
      "skuId" in filter
        ? sql`AND i.sku_id=${filter.skuId} AND s.ends_at>UTC_TIMESTAMP(3)`
        : "productId" in filter
          ? sql`AND p.id=${filter.productId} AND s.ends_at>UTC_TIMESTAMP(3)`
          : sql`AND i.id=${filter.itemId}`;
    const [rows] = await db.execute(
      sql`${projection} ${where} ORDER BY CASE WHEN s.starts_at<=UTC_TIMESTAMP(3) AND s.ends_at>UTC_TIMESTAMP(3) THEN 0 WHEN s.starts_at>UTC_TIMESTAMP(3) THEN 1 ELSE 2 END, CASE WHEN s.ends_at<=UTC_TIMESTAMP(3) THEN -TIMESTAMPDIFF(SECOND,'1970-01-01',s.ends_at) ELSE TIMESTAMPDIFF(SECOND,'1970-01-01',s.starts_at) END,s.id,i.id LIMIT 100`,
    );
    return (rows as unknown as RawOffer[]).map((row) => normalize(row, locale));
  } catch (error) {
    if (isMissingFlashTable(error)) return [];
    throw error;
  }
}

/** Only call after the existing buyer or administrator order authorization.
 * Each allocation has an immutable SKU/price/quantity snapshot; mixed orders can have several. */
export async function readFlashOrderInfo(db: Database, orderId: number) {
  try {
    const [rows] = await db.execute(
      sql`SELECT sku_id AS skuId,activity_title AS title,unit_price AS price,ordinary_price AS ordinaryPrice,quantity FROM flash_sale_allocations WHERE order_id=${orderId} ORDER BY sku_id,item_id`,
    );
    return (
      rows as unknown as {
        skuId: number;
        title: string;
        price: string;
        ordinaryPrice: string;
        quantity: number;
      }[]
    ).map((row) => ({ ...row, skuId: Number(row.skuId), quantity: Number(row.quantity) }));
  } catch (error) {
    if (isMissingFlashTable(error)) return [];
    throw error;
  }
}

/** Flash activity URL resolves only an actual item-to-current published SKU/product mapping.
 * Disabled/expired events still route to purchase page; the live offer is independently checked there. */
export async function readFlashOfferTarget(
  db: Database,
  itemId: number,
): Promise<{ productId: number; skuId: number } | null> {
  try {
    const [rows] = await db.execute(
      sql`SELECT p.id AS productId,k.id AS skuId FROM flash_sale_items i JOIN product_skus k ON k.id=i.sku_id JOIN products p ON p.id=k.product_id WHERE i.id=${itemId} AND p.enabled=1 AND k.deleted_at IS NULL LIMIT 1`,
    );
    const row = (rows as unknown as { productId: number; skuId: number }[])[0];
    return row ? { productId: Number(row.productId), skuId: Number(row.skuId) } : null;
  } catch (error) {
    if (isMissingFlashTable(error)) return null;
    throw error;
  }
}
