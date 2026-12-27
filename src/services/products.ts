"use server";

import { ProductOrderBy } from "@/enums/product";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { findHotProductNames, findProductDetails, searchProducts } from "@/modules/products/read";
import { readProductPurchaseOptions } from "@/modules/products/purchase";
import { recommendProducts } from "@/modules/products/recommendation/read";
import {
  normalizeContext,
  type RecommendationContext,
} from "@/modules/products/recommendation/model";
import type { RecommendedProduct } from "@/types/product";

/** Request-time public purchase data. Never put this result in ISR or a shared cache. */
export async function readPublicPurchase(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const product = await findProductDetails(String(id));
  if (!product) return null;
  return { product, ...(await readProductPurchaseOptions(product.id)) };
}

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

export async function findRecommendedProducts(
  limits = 10,
  context?: RecommendationContext,
): Promise<RecommendedProduct[]> {
  const db = getDatabase();
  // Resolve the authenticated viewer server-side. Guests use the same live
  // eligibility checks including global offer capacity, but no personal quota.
  const viewerId = normalizeContext(context).cartStyle ? ((await currentUserId()) ?? 0) : undefined;
  return recommendProducts(db, limits, context, viewerId);
}
