import type { Database } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import type { Candidate } from "./model";

/** A request-scoped read, never cached by viewer. Rank only variants for which
 * adding one unit could pass the same live stock, quote and quota gates as writeCart.
 * The final add/checkout still performs its own transactional validation. */
export function eligibleRecommendationQuery(ids: number[], userId: number) {
  return sql`
WITH variants AS (
  SELECT p.id productId,k.id skuId,k.name skuName,k.translations skuTranslations,k.picture_url pictureUrl,k.price ordinaryPrice,
    k.original_price originalPrice,k.stocks,k.limits,k.attribute_revision attributeRevision
  FROM products p JOIN product_skus k ON k.product_id=p.id
  WHERE p.id IN (${sql.join(ids, sql`,`)}) AND p.enabled=1 AND k.deleted_at IS NULL AND k.stocks>0
    AND (p.launch_status IS NULL OR (p.launch_status='scheduled' AND p.launch_starts_at<=UTC_TIMESTAMP(3)))
    AND NOT EXISTS(SELECT 1 FROM product_customization_configs c WHERE c.product_id=p.id AND c.published_revision IS NOT NULL)
), cart_usage AS (
  SELECT c.sku_id,
    SUM(c.quantity) total,
    SUM(CASE WHEN c.line_key='' THEN c.quantity ELSE 0 END) ordinaryQuantity,
    MAX(CASE WHEN c.line_key='' THEN c.flash_item_id END) previousOffer,
    MAX(CASE WHEN c.line_key='' THEN c.flash_unit_price END) previousPrice,
    MAX(c.attribute_revision<>v.attributeRevision) staleRevision
  FROM variants v JOIN cart_items c ON c.user_id=${userId} AND c.sku_id=v.skuId
  GROUP BY c.sku_id
), active_offers AS (
  SELECT i.sku_id skuId,i.id offerId,i.price offerPrice,i.capacity-i.reserved remaining,
    i.per_user_limit userLimit,
    TIMESTAMPDIFF(MICROSECOND,'1970-01-01',s.ends_at) DIV 1000 endsAt,
    ROW_NUMBER() OVER(PARTITION BY i.sku_id ORDER BY s.starts_at,s.id,i.id) offerRank
  FROM variants v JOIN flash_sale_items i ON i.sku_id=v.skuId
  JOIN flash_sale_sessions s ON s.id=i.session_id
  WHERE s.enabled=1 AND s.starts_at<=UTC_TIMESTAMP(3) AND s.ends_at>UTC_TIMESTAMP(3)
    AND i.price>0 AND i.price<v.ordinaryPrice
), eligible AS (
  SELECT v.*,o.offerId flashItemId,o.offerPrice flashUnitPrice,o.endsAt,
    COALESCE(o.offerPrice,v.ordinaryPrice) price,
    ROW_NUMBER() OVER(PARTITION BY v.productId ORDER BY COALESCE(o.offerPrice,v.ordinaryPrice),v.skuId) variantRank
  FROM variants v LEFT JOIN cart_usage c ON c.sku_id=v.skuId
  LEFT JOIN active_offers o ON o.skuId=v.skuId AND o.offerRank=1
  WHERE COALESCE(c.staleRevision,0)=0
    AND COALESCE(c.total,0)+1<=v.stocks
    AND (v.limits IS NULL OR v.limits=0 OR COALESCE(c.total,0)+1<=v.limits)
    AND (c.previousOffer IS NULL OR (c.previousOffer=o.offerId AND c.previousPrice=o.offerPrice))
    AND (o.offerId IS NULL OR (
      COALESCE(c.ordinaryQuantity,0)+1<=100
      AND COALESCE(c.ordinaryQuantity,0)+1<=o.remaining
      AND (o.userLimit IS NULL OR COALESCE(c.ordinaryQuantity,0)+1+COALESCE((
        SELECT SUM(a.quantity) FROM flash_sale_allocations a
        WHERE a.item_id=o.offerId AND a.user_id=${userId} AND a.released_at IS NULL
      ),0)<=o.userLimit)
    ))
)
SELECT productId,skuId,skuName,skuTranslations,pictureUrl,ordinaryPrice,originalPrice,stocks,limits,attributeRevision,
  price,flashItemId,flashUnitPrice,endsAt,
  TIMESTAMPDIFF(MICROSECOND,'1970-01-01',UTC_TIMESTAMP(3)) DIV 1000 serverNow
FROM eligible WHERE variantRank=1`;
}

type EligibleVariant = {
  productId: number;
  skuId: number;
  skuName: string;
  skuTranslations?: Candidate["skuTranslations"];
  pictureUrl: string;
  ordinaryPrice: string;
  originalPrice: string | null;
  stocks: number;
  limits: number | null;
  attributeRevision: number;
  price: string;
  flashItemId: number | null;
  flashUnitPrice: string | null;
  endsAt: number | null;
  serverNow: number;
};

export async function eligibleRecommendationCandidates(
  db: Database,
  candidates: Candidate[],
  userId: number,
): Promise<Candidate[]> {
  if (!candidates.length) return [];
  const [rows] = await db.execute(
    eligibleRecommendationQuery(
      candidates.map((p) => p.id),
      userId,
    ),
  );
  const byProduct = new Map(
    (rows as unknown as EligibleVariant[]).map((row) => [Number(row.productId), row]),
  );
  return candidates.flatMap((candidate) => {
    const row = byProduct.get(candidate.id);
    if (!row) return [];
    return [
      {
        ...candidate,
        skuId: Number(row.skuId),
        skuName: row.skuName,
        skuTranslations: row.skuTranslations,
        fullName: [candidate.productName, row.skuName].filter(Boolean).join(" "),
        pictureUrl: row.pictureUrl,
        stocks: Number(row.stocks),
        limits: row.limits == null ? null : Number(row.limits),
        attributeRevision: Number(row.attributeRevision),
        price: row.price,
        originalPrice: row.originalPrice,
        ordinaryPrice: row.ordinaryPrice,
        flashItemId: row.flashItemId == null ? null : Number(row.flashItemId),
        flashUnitPrice: row.flashUnitPrice,
        flashTiming:
          row.flashItemId && row.endsAt
            ? { endsAt: Number(row.endsAt), serverNow: Number(row.serverNow) }
            : undefined,
      },
    ];
  });
}
