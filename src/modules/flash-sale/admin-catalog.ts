import {
  rankProductIds,
  rankedProductFilter,
  rankedProductOrder,
} from "@/modules/products/admin-search";
import type { Database } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
export type FlashEligibility = "eligible" | "unpublished" | "customized" | "price";
export type FlashLaunch = {
  launchStatus: "scheduled" | "paused" | null;
  launchStartsAt: string | null;
};
export type FlashCatalogProduct = FlashLaunch & {
  id: number;
  name: string;
  pictureUrl: string;
  skuCount: number;
  eligibility: FlashEligibility;
};
export type FlashCatalogSku = FlashLaunch & {
  skuId: number;
  productId: number;
  name: string;
  skuName: string;
  pictureUrl: string;
  price: string;
  stocks: number;
  eligibility: FlashEligibility;
};
export type FlashCatalogPage<T> = { rows: T[]; page: number; hasMore: boolean };
const productSize = 20,
  skuSize = 30;
const productEligibility = sql`CASE WHEN p.enabled=0 THEN 'unpublished' WHEN c.published_revision IS NOT NULL THEN 'customized' ELSE 'eligible' END`;
const skuEligibility = sql`CASE WHEN k.deleted_at IS NOT NULL OR p.enabled=0 THEN 'unpublished' WHEN c.published_revision IS NOT NULL THEN 'customized' WHEN k.price<=0.01 THEN 'price' ELSE 'eligible' END`;
const skuProjection = sql`SELECT k.id AS skuId,p.id AS productId,p.name,k.name AS skuName,COALESCE(NULLIF(k.picture_url,''),p.picture_url) AS pictureUrl,k.price,k.stocks,p.launch_status AS launchStatus,DATE_FORMAT(p.launch_starts_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS launchStartsAt,${skuEligibility} AS eligibility FROM product_skus k JOIN products p ON p.id=k.product_id LEFT JOIN product_customization_configs c ON c.product_id=p.id`;
function query(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}
function page(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= 1000
    ? value
    : 1;
}
function id(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function normalizeSku(row: FlashCatalogSku): FlashCatalogSku {
  return {
    ...row,
    skuId: Number(row.skuId),
    productId: Number(row.productId),
    stocks: Number(row.stocks),
    price: String(row.price),
  };
}
export async function searchFlashProducts(
  db: Database,
  value: unknown,
  pageValue: unknown,
): Promise<FlashCatalogPage<FlashCatalogProduct>> {
  const q = query(value),
    p = page(pageValue);
  const ranked = await rankProductIds(db, q);
  const predicate = rankedProductFilter(sql`p.id`, ranked);
  const filter = predicate ? sql`WHERE ${predicate}` : sql``;
  const relevance = rankedProductOrder(sql`p.id`, ranked);
  const [rows] = await db.execute(
    sql`SELECT p.id,p.name,p.picture_url AS pictureUrl,(SELECT COUNT(*) FROM product_skus k WHERE k.product_id=p.id AND k.deleted_at IS NULL) AS skuCount,p.launch_status AS launchStatus,DATE_FORMAT(p.launch_starts_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS launchStartsAt,${productEligibility} AS eligibility FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id ${filter} ORDER BY (p.enabled=1 AND c.published_revision IS NULL) DESC,${relevance ?? sql`p.name`},p.id LIMIT ${productSize + 1} OFFSET ${(p - 1) * productSize}`,
  );
  const result = (rows as unknown as FlashCatalogProduct[]).map((r) => ({
    ...r,
    id: Number(r.id),
    skuCount: Number(r.skuCount),
  }));
  return { rows: result.slice(0, productSize), page: p, hasMore: result.length > productSize };
}
export async function searchFlashSkus(
  db: Database,
  productId: unknown,
  value: unknown,
  pageValue: unknown,
): Promise<FlashCatalogPage<FlashCatalogSku>> {
  const p = page(pageValue),
    q = query(value);
  if (!id(productId)) return { rows: [], page: 1, hasMore: false };
  const filter = q ? sql`AND (LOCATE(${q},k.name)>0 OR CAST(k.id AS CHAR)=${q})` : sql``;
  const [rows] = await db.execute(
    sql`${skuProjection} WHERE k.deleted_at IS NULL AND k.product_id=${productId} ${filter} ORDER BY k.id LIMIT ${skuSize + 1} OFFSET ${(p - 1) * skuSize}`,
  );
  const result = (rows as unknown as FlashCatalogSku[]).map(normalizeSku);
  return { rows: result.slice(0, skuSize), page: p, hasMore: result.length > skuSize };
}
export async function selectedFlashSkus(db: Database, values: unknown): Promise<FlashCatalogSku[]> {
  if (!Array.isArray(values) || values.length > 10000 || !values.every(id)) return [];
  const ids = [...new Set(values as number[])];
  if (!ids.length) return [];
  const result: FlashCatalogSku[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const [rows] = await db.execute(
      sql`${skuProjection} WHERE k.id IN (${sql.join(
        ids.slice(i, i + 500).map((v) => sql`${v}`),
        sql`,`,
      )}) ORDER BY p.name,k.id`,
    );
    result.push(...(rows as unknown as FlashCatalogSku[]).map(normalizeSku));
  }
  return result;
}
