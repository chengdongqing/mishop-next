"use server";

import { parseLocale } from "@/i18n/locales";
import { ProductOrderBy } from "@/enums/product";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { findHotProductNames, searchProducts } from "@/modules/products/read";
import { readStorefrontPurchase } from "@/modules/storefront/purchase";
import { recommendProducts } from "@/modules/products/recommendation/read";
import {
  normalizeContext,
  type RecommendationContext,
} from "@/modules/products/recommendation/model";
import type { RecommendedProduct } from "@/types/product";

/** Request-time public purchase data. Never put this result in ISR or a shared cache. */
export async function readPublicPurchase(id: number, locale?: string) {
  return readStorefrontPurchase(id, { locale: parseLocale(locale) });
}

/** Public suggestions use exactly the same enabled-only relevance engine. */
export async function suggestStoreProducts(raw: unknown, locale?: string): Promise<string[]> {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 100) return [];
  const result = await searchProducts({
    keyword: raw,
    locale: parseLocale(locale),
    orderBy: ProductOrderBy.RELEVANCE,
    size: 8,
    page: 1,
  });
  return result.searchDegraded ? [] : result.data.map((item) => item.name);
}

/** Keep popularity out of event-only route HTML; no user data or caller-supplied limit. */
export async function readPublicHotProductNames(locale?: string) {
  return findHotProductNames(undefined, parseLocale(locale));
}

export async function findRecommendedProducts(
  limits = 10,
  context?: RecommendationContext,
  locale?: string,
): Promise<RecommendedProduct[]> {
  const db = getDatabase();
  // Resolve the authenticated viewer server-side. Guests use the same live
  // eligibility checks including global offer capacity, but no personal quota.
  const viewerId = normalizeContext(context).cartStyle ? ((await currentUserId()) ?? 0) : undefined;
  return recommendProducts(db, limits, context, viewerId, parseLocale(locale));
}
