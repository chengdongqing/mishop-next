"use server";
import { findHotProductNames, searchProducts } from "@/modules/products/read";
import { ProductOrderBy } from "@/enums/product";
/** Public suggestions use exactly the same enabled-only relevance engine. */
export async function suggestStoreProducts(raw: unknown): Promise<string[]> {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 100) return [];
  const result = await searchProducts({
    keyword: raw,
    orderBy: ProductOrderBy.RELEVANCE,
    size: 8,
    page: 1,
  });
  return result.searchDegraded ? [] : result.data.map((item) => item.name);
}

/** Keep popularity out of event-only route HTML; no user data or caller-supplied limit. */
export async function readPublicHotProductNames() {
  return findHotProductNames();
}
