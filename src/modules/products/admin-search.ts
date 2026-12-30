import { ProductSearchIndex } from "./search-engine";
import {
  makeSearchDocument,
  addSearchLabel,
  addSearchSku,
  type MutableSearchDocument,
} from "./search-document";
import { type Database } from "@/infrastructure/database";
import {
  products,
  productCategories,
  productSkus,
  productLabels,
  productLabelRelations,
} from "@/lib/schema";
import { eq, isNull, sql, type SQLWrapper } from "drizzle-orm";

/** One search engine, two visibility-scoped indexes. Unpublished catalog data
 * is never included in the storefront's Redis namespace. */
export async function rankProductIds(
  db: Database,
  keyword: string,
  scope: "public" | "admin" = "admin",
) {
  const q = keyword.trim().slice(0, 100);
  if (!q) return null;
  if (process.env.NODE_ENV !== "test") {
    try {
      const { rankCatalogSearch } = await import("./search-catalog");
      return (await rankCatalogSearch(q, scope)).map((row) => row.id);
    } catch {
      console.warn(
        "Catalog search unavailable; using reference search for the authorized catalog.",
      );
    }
  }
  return referenceRank(db, q, scope === "public");
}

export function rankedProductFilter(column: SQLWrapper, ids: number[] | null) {
  return ids === null
    ? undefined
    : ids.length
      ? sql`${column} in (select product_id from JSON_TABLE(${JSON.stringify(ids)}, '$[*]' columns (product_id int path '$')) as ranked_products)`
      : sql`false`;
}
export function rankedProductOrder(column: SQLWrapper, ids: number[] | null) {
  return ids?.length
    ? sql`(select rank_no from JSON_TABLE(${JSON.stringify(ids)}, '$[*]' columns (product_id int path '$', rank_no for ordinality)) as ranked_order where ranked_order.product_id = ${column})`
    : undefined;
}
async function referenceRank(db: Database, keyword: string, publishedOnly: boolean) {
  const [sources, categories, skus, labels] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        translations: products.translations,
        attributeTranslations: products.attributeTranslations,
        slug: products.slug,
        description: products.description,
        categoryId: products.categoryId,
      })
      .from(products)
      .where(publishedOnly ? eq(products.enabled, true) : undefined),
    db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        translations: productCategories.translations,
        parentId: productCategories.parentId,
      })
      .from(productCategories),
    db
      .select({
        id: productSkus.id,
        productId: productSkus.productId,
        name: productSkus.name,
        translations: productSkus.translations,
        attributes: productSkus.attributes,
      })
      .from(productSkus)
      .where(isNull(productSkus.deletedAt)),
    db
      .select({
        productId: productLabelRelations.productId,
        name: productLabels.name,
        translations: productLabels.translations,
      })
      .from(productLabelRelations)
      .innerJoin(productLabels, eq(productLabels.id, productLabelRelations.labelId)),
  ]);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const documents = new Map<number, MutableSearchDocument>();
  const bySource = new Map(sources.map((source) => [source.id, source]));
  for (const source of sources) {
    const category = categoryMap.get(source.categoryId);
    const parent = category ? categoryMap.get(category.parentId) : undefined;
    documents.set(source.id, makeSearchDocument(source, category, parent));
  }
  for (const sku of skus) {
    const doc = documents.get(sku.productId),
      source = bySource.get(sku.productId);
    if (doc && source) addSearchSku(doc, source, sku);
  }
  for (const label of labels) {
    const doc = documents.get(label.productId);
    if (doc) addSearchLabel(doc, label);
  }
  return new ProductSearchIndex([...documents.values()]).search(keyword).map((row) => row.id);
}
