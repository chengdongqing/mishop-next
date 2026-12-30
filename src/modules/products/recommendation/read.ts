import type { Database } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import { createLiveCommerceBatcher } from "@/modules/storefront/live-commerce-batcher";
import {
  buildSignals,
  emptySignals,
  collaborativeNeighbors,
  normalizeContext,
  rankRecommendations,
  recommendationLimit,
  type Candidate,
  type ProductSignal,
  type RecommendationContext,
  type SignalRow,
} from "./model";
import { localizedContent } from "@/i18n/localized-content";
import type { Locale } from "@/types/common";
import type { RecommendedProduct } from "@/types/product";
import { eligibleRecommendationCandidates } from "./eligibility";

/** Bounded recent order sample; only distinct counts leave MySQL. Never read
 * names, email, addresses, design/snapshot content or account behavior events.
 * Exclude canceled/refunded/unpaid and simulated orders, large wholesale-like
 * baskets, and suppress signals based on fewer than three different buyers. */
export const signalQuery = sql`
WITH recent_orders AS (
  SELECT id,user_id,status,payment_time FROM orders ORDER BY id DESC LIMIT 2000
), paid_orders AS (
  SELECT o.id,o.user_id FROM recent_orders o
  WHERE o.status IN ('pending_packing','pending_shipping','pending_delivery','completed')
    AND o.payment_time>=UTC_TIMESTAMP()-INTERVAL 90 DAY
    AND (SELECT 1 FROM payment_attempts a FORCE INDEX (payment_order_history) WHERE a.order_id=o.id AND a.state='simulated' LIMIT 1) IS NULL
), items AS (
  SELECT o.id order_id,o.user_id,i.product_id
  FROM paid_orders o JOIN LATERAL(
    SELECT DISTINCT product_id FROM order_items WHERE order_id=o.id LIMIT 21
  ) i ON TRUE
), normal_orders AS (
  SELECT order_id FROM items GROUP BY order_id HAVING COUNT(*)<=20
), sample AS (
  SELECT i.* FROM items i JOIN normal_orders n ON n.order_id=i.order_id
)
(SELECT 'popular' kind,product_id anchor,NULL candidate,COUNT(DISTINCT user_id) buyers
 FROM sample GROUP BY product_id HAVING COUNT(DISTINCT user_id)>=3
 ORDER BY buyers DESC,anchor LIMIT 500)
UNION ALL
(SELECT 'pair' kind,a.product_id anchor,b.product_id candidate,COUNT(DISTINCT a.user_id) buyers
 FROM sample a JOIN sample b ON a.order_id=b.order_id AND a.product_id<b.product_id
 GROUP BY a.product_id,b.product_id HAVING COUNT(DISTINCT a.user_id)>=3
 ORDER BY buyers DESC,anchor,candidate LIMIT 2000)`;
const idsSql = (ids: number[]) =>
  sql.join(
    ids.map((i) => sql`${i}`),
    sql`,`,
  );
type CategoryPool = { id: number; products: number[] };
type CategoryChildren = { id: number; children: number[] };
type ReviewCount = { id: number; reviews: number };
type MetadataRow = { id: number; categoryId: number; rootId: number; labels: string | null };
const parseLabels = (value: string | null) =>
  (value ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0)
    .slice(0, 32);
async function metadata(db: Database, ids: number[]): Promise<ProductSignal[]> {
  const [rows] = await db.execute(sql`
 SELECT p.id,p.category_id categoryId,COALESCE(NULLIF(c.parent_id,0),p.category_id) rootId,
   GROUP_CONCAT(DISTINCT r.label_id ORDER BY r.label_id) labels
 FROM products p LEFT JOIN product_categories c ON c.id=p.category_id
 LEFT JOIN product_label_relations r ON r.product_id=p.id
 WHERE p.id IN (${idsSql(ids)}) AND p.enabled=1
 GROUP BY p.id,p.category_id,c.parent_id`);
  return (rows as unknown as MetadataRow[]).map((row) => ({
    ...row,
    labels: parseLabels(row.labels),
  }));
}
/** One bounded statement for requested categories; each lateral subquery is an indexed
 * category/availability lookup, not a browser-to-SQL N+1. */
async function categoryPool(db: Database, ids: number[]): Promise<CategoryPool[]> {
  const [rows] = await db.execute(sql`
 SELECT categories.id,p.id productId FROM JSON_TABLE(${JSON.stringify(ids)},'$[*]' COLUMNS(id INT PATH '$')) categories
 JOIN LATERAL (SELECT id FROM products WHERE category_id=categories.id AND enabled=1
 AND (launch_status IS NULL OR (launch_status='scheduled' AND launch_starts_at<=UTC_TIMESTAMP(3)))
 AND EXISTS (SELECT 1 FROM product_skus sku WHERE sku.product_id=products.id AND sku.deleted_at IS NULL AND sku.stocks>0)
 ORDER BY sales DESC,id DESC LIMIT 16) p ON TRUE`);
  const grouped = new Map(ids.map((id) => [id, [] as number[]]));
  for (const row of rows as unknown as { id: number; productId: number }[])
    grouped.get(Number(row.id))?.push(Number(row.productId));
  return [...grouped].map(([id, products]) => ({ id, products }));
}
async function categoryChildren(db: Database, ids: number[]): Promise<CategoryChildren[]> {
  const [rows] = await db.execute(sql`
 SELECT roots.id,c.id childId FROM JSON_TABLE(${JSON.stringify(ids)},'$[*]' COLUMNS(id INT PATH '$')) roots
 JOIN LATERAL(SELECT id FROM product_categories WHERE parent_id=roots.id ORDER BY sort_no,id LIMIT 8) c ON TRUE`);
  const grouped = new Map(ids.map((id) => [id, [] as number[]]));
  for (const row of rows as unknown as { id: number; childId: number }[])
    grouped.get(Number(row.id))?.push(Number(row.childId));
  return [...grouped].map(([id, children]) => ({ id, children }));
}
/** Product/SKU eligibility is current at query time. One lowest in-stock SKU
 * per product, deterministic tie-break, no protected native product direct-add. */
export function liveCandidateQuery(ids: number[]) {
  return sql`
 SELECT p.id,p.id productId,p.slug productSlug,p.name productName,p.translations productTranslations,CONCAT_WS(' ',p.name,s.name) fullName,
 s.id skuId,s.name skuName,s.translations skuTranslations,s.picture_url pictureUrl,s.price,s.original_price originalPrice,s.limits,s.stocks,s.attribute_revision attributeRevision,
 p.category_id categoryId,COALESCE(NULLIF(c.parent_id,0),p.category_id) rootId,p.sales,
 TIMESTAMPDIFF(DAY,p.created_at,UTC_TIMESTAMP()) ageDays
 FROM products p LEFT JOIN product_categories c ON c.id=p.category_id
 JOIN LATERAL (SELECT id,name,translations,picture_url,price,original_price,limits,stocks,attribute_revision FROM product_skus
 WHERE product_id=p.id AND deleted_at IS NULL AND stocks>0 ORDER BY price,id LIMIT 1) s ON TRUE
 WHERE p.id IN (${idsSql(ids)}) AND p.enabled=1
 AND (p.launch_status IS NULL OR (p.launch_status='scheduled' AND p.launch_starts_at<=UTC_TIMESTAMP(3)))
 AND NOT EXISTS (SELECT 1 FROM product_customization_configs config WHERE config.product_id=p.id AND config.published_revision IS NOT NULL)`;
}
type CandidateRow = Omit<Candidate, "labels" | "reviews">;
async function liveCandidates(db: Database, ids: number[]): Promise<Candidate[]> {
  const [rows] = await db.execute(liveCandidateQuery(ids));
  const list = rows as unknown as CandidateRow[];
  // All label lookups batched; no per-card queries.
  const meta = list.length
    ? await metadata(
        db,
        list.map((r) => r.id),
      )
    : [];
  const byId = new Map(meta.map((row) => [row.id, row]));
  return list.map((row) => ({
    ...row,
    id: Number(row.id),
    productId: Number(row.productId),
    skuId: Number(row.skuId),
    stocks: Number(row.stocks),
    attributeRevision: Number(row.attributeRevision),
    categoryId: Number(row.categoryId),
    rootId: Number(row.rootId),
    sales: Number(row.sales),
    ageDays: Number(row.ageDays),
    labels: byId.get(row.id)?.labels ?? [],
    reviews: 0,
  }));
}
async function reviewCounts(db: Database, ids: number[]): Promise<ReviewCount[]> {
  const [rows] = await db.execute(sql`
 SELECT product_id id,COUNT(*) reviews FROM product_reviews
 WHERE product_id IN (${idsSql(ids)}) AND visible=1 AND rating>=3 GROUP BY product_id`);
  const found = new Map(
    (rows as unknown as { id: number; reviews: number }[]).map((r) => [
      Number(r.id),
      Number(r.reviews),
    ]),
  );
  return ids.map((id) => ({ id, reviews: found.get(id) ?? 0 }));
}
/** Fixed shared snapshots, including pending single-flight. A failed refresh is
 * not cached; no per-customer or cart combination cache keys. */
function snapshot<T>(load: () => Promise<T>, ttl: number) {
  let entry: { at: number; pending: boolean; promise: Promise<T> } | undefined;
  return () => {
    if (!entry || (!entry.pending && Date.now() - entry.at >= ttl)) {
      const current: { at: number; pending: boolean; promise: Promise<T> } = {
        at: Date.now(),
        pending: true,
        promise: Promise.resolve(undefined as T) as Promise<T>,
      };
      current.promise = load()
        .then((value) => {
          current.pending = false;
          return value;
        })
        .catch((error) => {
          if (entry === current) entry = undefined;
          throw error;
        });
      entry = current;
    }
    return entry.promise;
  };
}
type Engine = ReturnType<typeof makeEngine>;
function makeEngine(db: Database) {
  return {
    signals: snapshot(async () => {
      try {
        const [rows] = await db.execute(signalQuery);
        return buildSignals(rows as unknown as SignalRow[]);
      } catch {
        console.warn("Recommendation aggregate unavailable; using catalog signals.");
        return emptySignals();
      }
    }, 300000),
    global: snapshot(async () => {
      const [hot] = await db.execute(
        sql`SELECT id FROM products WHERE enabled=1
 AND (launch_status IS NULL OR (launch_status='scheduled' AND launch_starts_at<=UTC_TIMESTAMP(3)))
 AND EXISTS(SELECT 1 FROM product_skus sku WHERE sku.product_id=products.id AND sku.deleted_at IS NULL AND sku.stocks>0)
 AND NOT EXISTS(SELECT 1 FROM product_customization_configs pc WHERE pc.product_id=products.id AND pc.published_revision IS NOT NULL)
 ORDER BY sales DESC,id DESC LIMIT 80`,
      );
      const [recent] = await db.execute(sql`SELECT id FROM products ORDER BY id DESC LIMIT 48`);
      return [
        ...new Set(
          [...(hot as unknown as { id: number }[]), ...(recent as unknown as { id: number }[])].map(
            (row) => Number(row.id),
          ),
        ),
      ];
    }, 30000),
    meta: createLiveCommerceBatcher((ids) => metadata(db, ids), {
      maxEntries: 1024,
      maxBatch: 128,
      ttlMs: 30000,
    }),
    children: createLiveCommerceBatcher((ids) => categoryChildren(db, ids), {
      maxEntries: 256,
      maxBatch: 32,
      ttlMs: 30000,
    }),
    category: createLiveCommerceBatcher((ids) => categoryPool(db, ids), {
      maxEntries: 256,
      maxBatch: 32,
      ttlMs: 30000,
    }),
    live: createLiveCommerceBatcher((ids) => liveCandidates(db, ids), {
      maxEntries: 4096,
      maxBatch: 256,
      ttlMs: 1000,
    }),
    reviews: createLiveCommerceBatcher((ids) => reviewCounts(db, ids), {
      maxEntries: 2048,
      maxBatch: 200,
      ttlMs: 60000,
    }),
  };
}
const engines = new WeakMap<Database, Engine>();
function engine(db: Database) {
  let e = engines.get(db);
  if (!e) {
    e = makeEngine(db);
    engines.set(db, e);
  }
  return e;
}
export async function recommendProducts(
  db: Database,
  limits = 10,
  input?: RecommendationContext,
  viewerId?: number,
  locale: Locale = "zh-CN",
): Promise<RecommendedProduct[]> {
  const limit = recommendationLimit(limits);
  if (!limit) return [];
  const { ids, exclude, categoryId } = normalizeContext(input),
    e = engine(db);
  const [context, signals, global] = await Promise.all([e.meta.read(ids), e.signals(), e.global()]);
  // Resolve child categories in one indexed query. Limit neighborhood expansion
  // and keep seed categories first so a large root cannot swamp the chosen context.
  const direct = [
    ...new Set([...context.map((p) => p.categoryId), ...(categoryId ? [categoryId] : [])]),
  ];
  const roots = [
    ...new Set([...context.map((p) => p.rootId), ...(categoryId ? [categoryId] : [])]),
  ];
  const adjacent = (await e.children.read(roots.filter((n) => n > 0))).flatMap(
    (row) => row.children,
  );
  const categoryIds = [...new Set([...direct, ...adjacent])].filter((n) => n > 0).slice(0, 8);
  const pools = await e.category.read(categoryIds);
  const related = [...collaborativeNeighbors(ids, signals)]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 36)
    .map(([id]) => id);
  const popular = [...signals.popular]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 40)
    .map(([id]) => id);
  const blocked = new Set([...ids, ...exclude]);
  const candidates = [
    ...new Set([...related, ...pools.flatMap((p) => p.products), ...popular, ...global]),
  ]
    .filter((id) => !blocked.has(id))
    .slice(0, 256);
  const publicCandidates = await e.live.read(candidates);
  // Viewer-specific eligibility must precede ranking, so a blocked product
  // can be replaced by another variant or a subsequent candidate.
  const live =
    viewerId === undefined
      ? publicCandidates
      : await eligibleRecommendationCandidates(db, publicCandidates, viewerId);
  // Explicit root browsing and seed sibling categories are meaningful fallback
  // context even when the root itself has no products.
  const enrichedContext = context.concat(
    categoryId && !context.some((x) => x.categoryId === categoryId)
      ? [{ id: 0, categoryId, rootId: categoryId, labels: [] }]
      : [],
  );
  const ranked = rankRecommendations(
    live,
    enrichedContext,
    categoryId,
    signals,
    [...blocked],
    limit,
  );
  const reviews = new Map(
    (await e.reviews.read(ranked.map((p) => p.id))).map((r) => [r.id, r.reviews]),
  );
  return ranked.map((row) => {
    const productName = localizedContent(row.productName, row.productTranslations, "name", locale);
    const skuName = localizedContent(row.skuName, row.skuTranslations, "name", locale);
    return {
      productId: row.productId,
      productSlug: row.productSlug,
      productName,
      fullName: [productName, skuName].filter(Boolean).join(" "),
      skuId: row.skuId,
      skuName,
      pictureUrl: row.pictureUrl,
      price: row.price,
      originalPrice: row.originalPrice,
      ...(viewerId === undefined
        ? {}
        : {
            ordinaryPrice: row.ordinaryPrice,
            flashItemId: row.flashItemId,
            flashUnitPrice: row.flashUnitPrice,
            flashTiming: row.flashTiming,
          }),
      stocks: row.stocks,
      limits: row.limits,
      attributeRevision: row.attributeRevision,
      reviews: reviews.get(row.id) ?? 0,
    };
  });
}
