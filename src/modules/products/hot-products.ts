import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { databaseUrl } from "@/infrastructure/config";
import { getDatabase, type Database } from "@/infrastructure/database";
import { PUBLIC_TAGS } from "@/modules/storefront/public-cache";
import { BEHAVIOR_RETENTION_DAYS } from "@/modules/analytics/policy";
import { localizedContent, type LocalizedContentTranslations } from "@/i18n/localized-content";
import type { Locale } from "@/types/common";
import { sql } from "drizzle-orm";

export const HOT_PRODUCT_LIMIT = 10;

/** Public popularity, never raw search terms: actual keyword result-card clicks
 * take precedence. Ordinary product clicks and real paid quantity provide a
 * fallback when keyword-click data is sparse. Impressions do not count. */
async function readRankedHotRows(db: Database = getDatabase()) {
  const [rows] = await db.execute(sql`
    WITH click_paths AS (
      SELECT SUBSTRING_INDEX(SUBSTRING(page,11),'/',1) AS route_token,
        SUM(event_type='search_result_click') AS search_hits,
        SUM(event_type='product_click') AS general_hits
      FROM customer_behavior_events
      WHERE event_type IN ('search_result_click','product_click') AND page LIKE '/products/%'
        AND created_at >= DATE_SUB(NOW(), INTERVAL ${BEHAVIOR_RETENTION_DAYS} DAY)
      GROUP BY route_token
    ), paid_units AS (
      SELECT i.product_id, SUM(i.quantity) AS units
      FROM order_items i JOIN orders o ON o.id=i.order_id
      WHERE o.payment_time IS NOT NULL
        AND o.status NOT IN ('pending_payment','canceled','refunded')
      GROUP BY i.product_id
    ), product_metrics AS (
      SELECT p.id, p.name, ANY_VALUE(p.translations) translations, COALESCE(SUM(c.search_hits),0) AS search_clicks,
        COALESCE(SUM(c.general_hits),0) AS general_clicks, COALESCE(s.units,0) AS units
      FROM products p LEFT JOIN click_paths c ON
        CASE WHEN c.route_token REGEXP '^[0-9]+$'
          THEN p.id=CAST(c.route_token AS UNSIGNED) ELSE p.slug=c.route_token END
      LEFT JOIN paid_units s ON s.product_id=p.id
      WHERE p.enabled=1 AND TRIM(p.name)<>''
      GROUP BY p.id,p.name,s.units HAVING search_clicks>0 OR general_clicks>0 OR units>0
    ), ranked AS (
      SELECT id, name, translations, search_clicks, general_clicks, units,
        ROW_NUMBER() OVER (PARTITION BY LOWER(TRIM(name)) ORDER BY search_clicks DESC, general_clicks DESC, units DESC, id DESC) AS name_rank
      FROM product_metrics
    ) SELECT name, translations FROM ranked WHERE name_rank=1 ORDER BY search_clicks DESC, general_clicks DESC, units DESC, id DESC
      LIMIT ${HOT_PRODUCT_LIMIT}
  `);
  return rows as unknown as { name: string; translations?: LocalizedContentTranslations | null }[];
}
function localizeRows(rows: Awaited<ReturnType<typeof readRankedHotRows>>, locale: Locale) {
  return [
    ...new Set(rows.map((row) => localizedContent(row.name, row.translations, "name", locale))),
  ];
}
export async function readRankedHotProductNames(
  db: Database = getDatabase(),
  locale: Locale = "zh-CN",
): Promise<string[]> {
  return localizeRows(await readRankedHotRows(db), locale);
}

/** Only the Top 10 result is shared briefly. This live-only cache is NOT read
 * during ISR generation; it is refreshed by storefront client requests. */
export async function findHotProductNames(
  limits = HOT_PRODUCT_LIMIT,
  locale: Locale = "zh-CN",
): Promise<string[]> {
  const limit = Number.isSafeInteger(limits)
    ? Math.min(Math.max(limits, 0), HOT_PRODUCT_LIMIT)
    : HOT_PRODUCT_LIMIT;
  if (!limit) return [];
  if (process.env.NODE_ENV === "test")
    return (await readRankedHotProductNames(getDatabase(), locale)).slice(0, limit);
  const namespace = createHash("sha256").update(databaseUrl()).digest("hex").slice(0, 24);
  const names = await unstable_cache(readRankedHotRows, ["mishop-live-hot-top10-i18n", namespace], {
    revalidate: 30,
    tags: [PUBLIC_TAGS.hotNames],
  })();
  return localizeRows(names, locale).slice(0, limit);
}
