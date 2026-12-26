"use server";
import { getDatabase } from "@/infrastructure/database";
import type { RecommendedProduct } from "@/types/product";
import { currentUserId } from "@/modules/auth/session";
import { recommendProducts } from "@/modules/products/recommendation/read";
import {
  normalizeContext,
  type RecommendationContext,
} from "@/modules/products/recommendation/model";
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
