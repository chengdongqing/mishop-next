import { resolveVariantDisplayMedia, resolveVariantMedia } from "./variant-media";
import { readProductDynamicTabs } from "./dynamic-tabs-read";
import { hasLabelOrder, labelOrder } from "./label-order";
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
import { localizedContent } from "@/i18n/localized-content";
import type { Locale } from "@/types/common";
import { Page, PageRequest } from "@/types/common";
import { DetailProduct, SearchProduct } from "@/types/product";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  or,
  SQL,
  sql,
} from "drizzle-orm";

import { cache } from "react";

export interface SearchRequest extends PageRequest {
  locale: Locale;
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
    const ids = [...new Set((await rankCatalogSearch(keyword)).map((row) => row.id))];
    return { ids, degraded: false };
  } catch {
    // Use a labeled literal fallback; do not build a process-local index or
    // accept truncated Redis results, and never expose connection details.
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
  const countQuery = getDatabase().select({ total: count() }).from(products).$dynamic();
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
      ? sql`search_rank.rank_no`
      : getOrderBy(explicit);
  const listQuery = getDatabase()
    .select({
      id: products.id,
      name: products.name,
      translations: products.translations,
      slug: products.slug,
      price: products.price,
      originalPrice: products.originalPrice,
      hasMultipleSkus: products.hasMultipleSkus,
      pictureUrl: products.pictureUrl,
      variantMedia: products.variantMedia,
    })
    .from(products)
    .$dynamic();
  if (ranked !== null) listQuery.innerJoin(rankingTable(ranked), rankingJoin);
  const list = await listQuery
    .where(conditions)
    .orderBy(orderBy, desc(products.id))
    .limit(size)
    .offset(offset);
  const thumbnails = list.length
    ? await getDatabase()
        .select({
          productId: productSkus.productId,
          stocks: productSkus.stocks,
          pictureUrl: productSkus.pictureUrl,
          gallery: productSkus.gallery,
          mediaOverride: productSkus.mediaOverride,
          attributes: productSkus.attributes,
        })
        .from(productSkus)
        .where(
          and(
            inArray(
              productSkus.productId,
              list.map((product) => product.id),
            ),
            isNull(productSkus.deletedAt),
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
    data: list.map(({ translations, variantMedia, ...product }) => {
      const skus = byProduct.get(product.id) ?? [];
      return {
        ...product,
        name: localizedContent(product.name, translations, "name", request.locale ?? "zh-CN"),
        availability: availability(skus.length ? Number(skus.some((sku) => sku.stocks > 0)) : null),
        pictureUrls: searchThumbnails(
          skus.map((sku) => ({
            ...sku,
            ...resolveVariantMedia(variantMedia, sku, product.pictureUrl),
          })),
          product.pictureUrl,
        ),
      };
    }),
  };
}

function getSearchConditions(request: Partial<SearchRequest>, literal?: string) {
  const filters: SQL[] = [];

  filters.push(eq(products.enabled, true));
  if (literal) {
    // The degraded mode is literal only. Escape LIKE metacharacters before JSON_SEARCH;
    // use JSON string values, never user-built JSON paths or SQL fragments.
    const contains = "%" + literal.replace(/[!%_]/g, (c) => "!" + c) + "%";
    filters.push(
      or(
        sql`locate(${literal},${products.name}) > 0`,
        sql`locate(${literal},${products.slug}) > 0`,
        sql`locate(${literal},${products.description}) > 0`,
        sql`json_search(${products.translations}, 'one', ${contains}, '!') is not null`,
        sql`json_search(${products.attributeTranslations}, 'one', ${contains}, '!') is not null`,
        sql`exists (select 1 from ${productSkus} where ${productSkus.productId}=${products.id} and ${productSkus.deletedAt} is null and (
          locate(${literal},${productSkus.name}) > 0 or
          json_search(${productSkus.translations}, 'one', ${contains}, '!') is not null or
          json_search(${productSkus.attributes}, 'one', ${contains}, '!') is not null
        ))`,
        sql`exists (select 1 from ${productCategories} c left join ${productCategories} p on p.id=c.parent_id
          where c.id=${products.categoryId} and (locate(${literal},c.name)>0 or locate(${literal},p.name)>0 or
          json_search(c.translations,'one',${contains},'!') is not null or json_search(p.translations,'one',${contains},'!') is not null))`,
        sql`exists (select 1 from ${productLabelRelations} inner join ${productLabels}
          on ${productLabelRelations.labelId}=${productLabels.id} where ${productLabelRelations.productId}=${products.id} and (
          locate(${literal},${productLabels.name}) > 0 or json_search(${productLabels.translations},'one',${contains},'!') is not null))`,
      )!,
    );
  }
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
    filters.push(sql`exists (
      select 1 from ${productLabelRelations}
      where ${productLabelRelations.productId} = ${products.id}
        and ${productLabelRelations.labelId} = ${request.labelId}
    )`);
  }
  if (request.onlyAvailable) {
    filters.push(sql`exists (
      select 1 from ${productSkus}
      where ${productSkus.productId} = ${products.id} and ${productSkus.deletedAt} is null and ${productSkus.stocks} > 0
    )`);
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
      translations: productCategories.translations,
      parentId: productCategories.parentId,
    })
    .from(productCategories)
    .orderBy(productCategories.sortNo, productCategories.id);
  const counts = new Map<number, number>();
  const common = { onlyAvailable: request.onlyAvailable };
  if (ranked === null || ranked.length) {
    const query = db
      .select({ categoryId: products.categoryId, total: count() })
      .from(products)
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
      name: localizedContent(c.name, c.translations, "name", request.locale ?? "zh-CN"),
      count: (counts.get(c.id) ?? 0) + (rootCounts.get(c.id) ?? 0),
    }));
  const children = rootId
    ? categories
        .filter((c) => c.parentId === rootId)
        .map((c) => ({
          id: c.id,
          name: localizedContent(c.name, c.translations, "name", request.locale ?? "zh-CN"),
          count: counts.get(c.id) ?? 0,
        }))
    : [];
  let labels: SearchFacet[] = [];
  if (request.categoryId) {
    const all = await db
      .select({
        id: productLabels.id,
        name: productLabels.name,
        translations: productLabels.translations,
      })
      .from(productLabels)
      .where(eq(productLabels.categoryId, request.categoryId))
      .orderBy(labelOrder(await hasLabelOrder()), productLabels.id);
    const labelCounts = new Map<number, number>();
    if (ranked === null || ranked.length) {
      const query = db
        .select({ labelId: productLabelRelations.labelId, total: countDistinct(products.id) })
        .from(products)
        .innerJoin(productLabelRelations, eq(products.id, productLabelRelations.productId))
        .$dynamic();
      if (ranked !== null) query.innerJoin(rankingTable(ranked), rankingJoin);
      for (const row of await query
        .where(getSearchConditions({ ...common, categoryId: request.categoryId }, literal))
        .groupBy(productLabelRelations.labelId))
        labelCounts.set(row.labelId, row.total);
    }
    labels = all.map(({ translations, ...label }) => ({
      ...label,
      name: localizedContent(label.name, translations, "name", request.locale ?? "zh-CN"),
      count: labelCounts.get(label.id) ?? 0,
    }));
  }
  return [roots, children, labels];
}

export async function findProductCategories(parentId: number = 0, locale: Locale = "zh-CN") {
  const rows = await getDatabase()
    .select({
      id: productCategories.id,
      name: productCategories.name,
      translations: productCategories.translations,
    })
    .from(productCategories)
    .where(eq(productCategories.parentId, parentId))
    .orderBy(productCategories.sortNo, productCategories.id);
  return rows.map(({ translations, ...row }) => ({
    ...row,
    name: localizedContent(row.name, translations, "name", locale),
  }));
}

export async function findProductLabels(categoryId: number, locale: Locale = "zh-CN") {
  const rows = await getDatabase()
    .select({
      id: productLabels.id,
      name: productLabels.name,
      translations: productLabels.translations,
    })
    .from(productLabels)
    .where(eq(productLabels.categoryId, categoryId))
    .orderBy(labelOrder(await hasLabelOrder()), productLabels.id);
  return rows.map(({ translations, ...row }) => ({
    ...row,
    name: localizedContent(row.name, translations, "name", locale),
  }));
}

export { findHotProductNames } from "./hot-products";

/** Public introduction only, keyed by a real catalog ID (never an arbitrary search string). */
export async function findProductIntroduction(
  id: number,
  policy: "tagged" | "on-demand" = "tagged",
  locale: Locale = "zh-CN",
) {
  const read = async () => {
    const [row] = await getDatabase()
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        translations: products.translations,
        attributeTranslations: products.attributeTranslations,
        variantMedia: products.variantMedia,
        pictureUrl: products.pictureUrl,
        staticDetails: products.staticDetails,
        detailMode: products.detailMode,
        detailTemplate: products.detailTemplate,
      })
      .from(products)
      .where(and(eq(products.id, id), eq(products.enabled, true)))
      .limit(1);
    return row
      ? {
          ...row,
          dynamicTabs: await readProductDynamicTabs(getDatabase(), row.id, row.detailTemplate),
        }
      : null;
  };
  // Event-only product pages are cached as complete route HTML. Regeneration
  // must reread committed SQL, even if a Data Cache tag failed to invalidate.
  const row = await (policy === "on-demand"
    ? read()
    : publicData(["product-introduction-media", String(id)], [PUBLIC_TAGS.product(id)], read));
  if (!row) return null;
  const { translations, ...product } = row;
  return {
    ...product,
    name: localizedContent(row.name, translations, "name", locale),
    description: localizedContent(row.description, translations, "description", locale) || null,
    staticDetails:
      row.staticDetails?.map((group) => ({
        ...group,
        name: localizedContent(group.name, group.translations, "name", locale),
      })) ?? null,
    dynamicTabs:
      row.dynamicTabs?.map((tab) => ({
        ...tab,
        label: localizedContent(tab.label, tab.translations, "label", locale),
      })) ?? [],
  };
}

export const findProductDetails = cache(
  async (idOrSlug: string, locale: Locale = "zh-CN"): Promise<DetailProduct | null> => {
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
      .select({ id: products.id, variantMedia: products.variantMedia })
      .from(products)
      .where(and(...filters))
      .limit(1);
    if (!current) return null;
    const [introduction, skus] = await Promise.all([
      findProductIntroduction(current.id, "tagged", locale),
      getDatabase()
        .select({
          id: productSkus.id,
          productId: productSkus.productId,
          name: productSkus.name,
          translations: productSkus.translations,
          price: productSkus.price,
          originalPrice: productSkus.originalPrice,
          pictureUrl: productSkus.pictureUrl,
          gallery: productSkus.gallery,
          mediaOverride: productSkus.mediaOverride,
          attributes: productSkus.attributes,
          attributeRevision: productSkus.attributeRevision,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
        })
        .from(productSkus)
        .where(and(eq(productSkus.productId, current.id), isNull(productSkus.deletedAt)))
        .orderBy(productSkus.id),
    ]);
    return introduction
      ? {
          ...introduction,
          variantMedia: current.variantMedia,
          skus: skus.map(({ translations, ...sku }) => ({
            ...sku,
            ...resolveVariantDisplayMedia(current.variantMedia, sku, introduction.pictureUrl),
            displayName: localizedContent(sku.name, translations, "name", locale),
          })),
        }
      : null;
  },
);

function isNumericId(value: string) {
  return /^\d+$/.test(value);
}
