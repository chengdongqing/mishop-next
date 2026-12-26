import { PUBLIC_TAGS, publicData } from "@/modules/storefront/public-cache";
import { availability, searchThumbnails } from "./discovery";
import { ProductOrderBy } from "@/enums/product";
import { getDatabase } from "@/infrastructure/database";
import {
  productCategories,
  productLabelRelations,
  productLabels,
  products,
  productSkus,
} from "@/lib/schema";
import { createPaginationMeta } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { DetailProduct, SearchProduct } from "@/types/product";
import { and, asc, countDistinct, desc, eq, gt, inArray, or, SQL, sql } from "drizzle-orm";

import { cache } from "react";

export interface SearchRequest extends PageRequest {
  keyword: string;
  categoryId: number;
  labelId: number;
  orderBy: ProductOrderBy;
  onlyAvailable: boolean;
}

/** Rank only matched product IDs. One bound JSON_TABLE parameter avoids
 * thousands of SQL placeholders or client-side pagination. */
type Ranking = { ids: number[] | null; degraded: boolean };
export type SearchPage = Page<SearchProduct> & { searchDegraded: boolean };
const searchRanking = cache(async (keyword: string): Promise<Ranking> => {
  if (!keyword.trim()) return { ids: null, degraded: false };
  try {
    const { rankCatalogSearch } = await import("./search-catalog");
    const ids = (await rankCatalogSearch(keyword)).map((row) => row.id);
    return { ids, degraded: false };
  } catch {
    // Explicit labeled literal fallback; never instantiate old local index or
    // accept truncated Redis results, never expose connection details.
    console.warn("Redis catalog search unavailable; using literal product lookup.");
    return { ids: null, degraded: true };
  }
});
function rankingTable(ids: readonly number[]) {
  return sql`JSON_TABLE(${JSON.stringify(ids)}, '$[*]' COLUMNS (product_id INT PATH '$', rank_no FOR ORDINALITY)) AS search_rank`;
}
const rankingJoin = sql`search_rank.product_id = ${products.id}`;
export async function searchProducts(request: Partial<SearchRequest> = {}): Promise<SearchPage> {
  const keyword = (request.keyword ?? "").trim().slice(0, 100);
  const { ids: ranked, degraded } = await searchRanking(keyword);
  const conditions = getSearchConditions(request, degraded ? keyword : undefined);
  const countQuery = getDatabase()
    .select({ total: countDistinct(products.id) })
    .from(products)
    .leftJoin(productSkus, eq(products.id, productSkus.productId))
    .leftJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
    .$dynamic();
  if (ranked !== null && !ranked.length) {
    const { page, size, pages } = createPaginationMeta(request, 0);
    return { total: 0, page, size, pages, data: [], searchDegraded: degraded };
  }
  if (ranked !== null) countQuery.innerJoin(rankingTable(ranked), rankingJoin);
  const [{ total }] = await countQuery.where(conditions);
  const { page, size, offset, pages } = createPaginationMeta(request, total);
  const explicit = request.orderBy;
  const orderBy =
    ranked !== null && (!explicit || explicit === ProductOrderBy.RELEVANCE)
      ? sql`MIN(search_rank.rank_no)`
      : getOrderBy(explicit);
  const listQuery = getDatabase()
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      price: products.price,
      originalPrice: products.originalPrice,
      hasMultipleSkus: products.hasMultipleSkus,
      pictureUrl: products.pictureUrl,
      maxStock: sql<number | null>`max(${productSkus.stocks})`,
    })
    .from(products)
    .leftJoin(productSkus, eq(products.id, productSkus.productId))
    .leftJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
    .$dynamic();
  if (ranked !== null) listQuery.innerJoin(rankingTable(ranked), rankingJoin);
  const list = await listQuery
    .where(conditions)
    .groupBy(products.id)
    .orderBy(orderBy, desc(products.id))
    .limit(size)
    .offset(offset);
  const thumbnails = list.length
    ? await getDatabase()
        .select({
          productId: productSkus.productId,
          pictureUrl: productSkus.pictureUrl,
          attributes: productSkus.attributes,
        })
        .from(productSkus)
        .where(
          and(
            inArray(
              productSkus.productId,
              list.map((product) => product.id),
            ),
            request.onlyAvailable ? gt(productSkus.stocks, 0) : undefined,
          ),
        )
        .orderBy(asc(productSkus.id))
    : [];
  const byProduct = new Map<number, typeof thumbnails>();
  for (const sku of thumbnails) {
    const group = byProduct.get(sku.productId) ?? [];
    group.push(sku);
    byProduct.set(sku.productId, group);
  }
  return {
    total,
    page,
    size,
    pages,
    searchDegraded: degraded,
    data: list.map(({ maxStock, ...product }) => ({
      availability: availability(maxStock),
      ...product,
      pictureUrls: searchThumbnails(byProduct.get(product.id) ?? [], product.pictureUrl),
    })),
  };
}

function getSearchConditions(request: Partial<SearchRequest>, literal?: string) {
  const filters: SQL[] = [];

  filters.push(eq(products.enabled, true));
  if (literal)
    filters.push(
      or(
        sql`locate(${literal},${products.name}) > 0`,
        sql`locate(${literal},${products.slug}) > 0`,
      )!,
    );
  if (request.categoryId) {
    filters.push(sql`
        ${products.categoryId} in (
          select id from ${productCategories} 
          where ${productCategories.id} = ${request.categoryId} 
          or ${productCategories.parentId} = ${request.categoryId}
        )
      `);
  }
  if (request.labelId) {
    filters.push(eq(productLabelRelations.labelId, request.labelId));
  }
  if (request.onlyAvailable) {
    filters.push(gt(productSkus.stocks, 0));
  }

  return and(...filters);
}

function getOrderBy(orderBy?: ProductOrderBy) {
  switch (orderBy) {
    case ProductOrderBy.PRICE_ASC:
      return products.price;
    case ProductOrderBy.PRICE_DESC:
      return desc(products.price);
    case ProductOrderBy.SELLING:
      return desc(products.sales);
    case ProductOrderBy.RATING:
      return desc(products.rating);
    case ProductOrderBy.NEWEST:
    default:
      return desc(products.createdAt);
  }
}

export interface SearchFacet {
  id: number;
  name: string;
  count: number;
}
export async function findSearchFacets(
  request: Partial<SearchRequest>,
  rootId?: number,
): Promise<[SearchFacet[], SearchFacet[], SearchFacet[]]> {
  const keyword = (request.keyword ?? "").trim().slice(0, 100);
  const { ids: ranked, degraded } = await searchRanking(keyword);
  const literal = degraded ? keyword : undefined;
  const db = getDatabase();
  const categories = await db
    .select({
      id: productCategories.id,
      name: productCategories.name,
      parentId: productCategories.parentId,
    })
    .from(productCategories)
    .orderBy(productCategories.sortNo, productCategories.id);
  const counts = new Map<number, number>();
  const common = { onlyAvailable: request.onlyAvailable };
  if (ranked === null || ranked.length) {
    const query = db
      .select({ categoryId: products.categoryId, total: countDistinct(products.id) })
      .from(products)
      .leftJoin(productSkus, eq(products.id, productSkus.productId))
      .$dynamic();
    if (ranked !== null) query.innerJoin(rankingTable(ranked), rankingJoin);
    for (const row of await query
      .where(getSearchConditions(common, literal))
      .groupBy(products.categoryId))
      counts.set(row.categoryId, row.total);
  }
  const rootCounts = new Map<number, number>();
  for (const category of categories)
    if (category.parentId)
      rootCounts.set(
        category.parentId,
        (rootCounts.get(category.parentId) ?? 0) + (counts.get(category.id) ?? 0),
      );
  const roots = categories
    .filter((c) => c.parentId === 0)
    .map((c) => ({
      id: c.id,
      name: c.name,
      count: (counts.get(c.id) ?? 0) + (rootCounts.get(c.id) ?? 0),
    }));
  const children = rootId
    ? categories
        .filter((c) => c.parentId === rootId)
        .map((c) => ({ id: c.id, name: c.name, count: counts.get(c.id) ?? 0 }))
    : [];
  let labels: SearchFacet[] = [];
  if (request.categoryId) {
    const all = await db
      .select({ id: productLabels.id, name: productLabels.name })
      .from(productLabels)
      .where(eq(productLabels.categoryId, request.categoryId))
      .orderBy(productLabels.id);
    const labelCounts = new Map<number, number>();
    if (ranked === null || ranked.length) {
      const query = db
        .select({ labelId: productLabelRelations.labelId, total: countDistinct(products.id) })
        .from(products)
        .innerJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
        .leftJoin(productSkus, eq(products.id, productSkus.productId))
        .$dynamic();
      if (ranked !== null) query.innerJoin(rankingTable(ranked), rankingJoin);
      for (const row of await query
        .where(getSearchConditions({ ...common, categoryId: request.categoryId }, literal))
        .groupBy(productLabelRelations.labelId))
        labelCounts.set(row.labelId, row.total);
    }
    labels = all.map((label) => ({ ...label, count: labelCounts.get(label.id) ?? 0 }));
  }
  return [roots, children, labels];
}

export async function findProductCategories(parentId: number = 0) {
  return getDatabase()
    .select({
      id: productCategories.id,
      name: productCategories.name,
    })
    .from(productCategories)
    .where(eq(productCategories.parentId, parentId))
    .orderBy(productCategories.sortNo, productCategories.id);
}

export async function findProductLabels(categoryId: number) {
  return getDatabase()
    .select({
      id: productLabels.id,
      name: productLabels.name,
    })
    .from(productLabels)
    .where(eq(productLabels.categoryId, categoryId));
}

/** Public search suggestions: one bounded candidate cache across all layouts/locales.
 * Stable ordering uses the hot-sales ordering index, not RAND() over the catalog.
 */
export async function findHotProductNames(limits = 10) {
  const limit = Number.isSafeInteger(limits) ? Math.min(Math.max(limits, 0), 100) : 10;
  if (!limit) return [];
  const names = await publicData(["hot-names"], [PUBLIC_TAGS.hotNames], async () => {
    const rows = await getDatabase()
      .select({ name: products.name })
      .from(products)
      .where(eq(products.enabled, true))
      .orderBy(desc(products.sales), desc(products.id))
      .limit(100);
    return rows.map((row) => row.name);
  });
  return names.slice(0, limit);
}

/** Public introduction only, keyed by a real catalog ID (never an arbitrary search string). */
export async function findProductIntroduction(id: number, policy: "timed" | "on-demand" = "timed") {
  const read = async () => {
    const [row] = await getDatabase()
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        pictureUrl: products.pictureUrl,
        staticDetails: products.staticDetails,
        detailMode: products.detailMode,
        detailTemplate: products.detailTemplate,
      })
      .from(products)
      .where(and(eq(products.id, id), eq(products.enabled, true)))
      .limit(1);
    return row ?? null;
  };
  // Event-only product pages are cached as complete route HTML. Regeneration
  // must reread committed SQL, even if a timed Data Cache tag expires late.
  return policy === "on-demand"
    ? read()
    : publicData(["product-introduction", String(id)], [PUBLIC_TAGS.product(id)], read);
}

export const findProductDetails = cache(async (idOrSlug: string): Promise<DetailProduct | null> => {
  const filters: SQL[] = [];
  if (isNumericId(idOrSlug)) {
    const id = Number(idOrSlug);
    if (!Number.isSafeInteger(id) || id < 1) return null;
    filters.push(eq(products.id, id));
  } else {
    filters.push(eq(products.slug, idOrSlug));
  }
  filters.push(eq(products.enabled, true));
  // Live gate on every request prevents stale cached products from being opened.
  const [current] = await getDatabase()
    .select({ id: products.id })
    .from(products)
    .where(and(...filters))
    .limit(1);
  if (!current) return null;
  const [introduction, skus] = await Promise.all([
    findProductIntroduction(current.id),
    getDatabase()
      .select({
        id: productSkus.id,
        productId: productSkus.productId,
        name: productSkus.name,
        price: productSkus.price,
        originalPrice: productSkus.originalPrice,
        pictureUrl: productSkus.pictureUrl,
        gallery: productSkus.gallery,
        attributes: productSkus.attributes,
        attributeRevision: productSkus.attributeRevision,
        stocks: productSkus.stocks,
        limits: productSkus.limits,
      })
      .from(productSkus)
      .where(eq(productSkus.productId, current.id))
      .orderBy(productSkus.id),
  ]);
  return introduction ? { ...introduction, skus } : null;
});

function isNumericId(value: string) {
  return /^\d+$/.test(value);
}
