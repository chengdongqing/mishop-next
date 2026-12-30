"use server";
import { getDatabase, type Database } from "@/infrastructure/database";
import { products, productSkus } from "@/lib/schema";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { availability, type Availability } from "@/modules/products/discovery";
import { createLiveCommerceBatcher } from "@/modules/storefront/live-commerce-batcher";
export type LiveCommerce = {
  id: number;
  price: string;
  originalPrice: string | null;
  hasMultipleSkus: boolean;
  availability: Availability;
};

async function readDisplayRows(db: Database, ids: number[]): Promise<LiveCommerce[]> {
  // Stock availability is aggregated in one indexed join for all requested IDs.
  // This projection is public UI data only; mutation/checkout services re-read
  // current product/SKU state inside their existing transactional boundaries.
  const rows = await db
    .select({
      id: products.id,
      price: products.price,
      originalPrice: products.originalPrice,
      hasMultipleSkus: products.hasMultipleSkus,
      maxStock: sql<number | null>`max(${productSkus.stocks})`,
    })
    .from(products)
    .leftJoin(
      productSkus,
      and(eq(productSkus.productId, products.id), isNull(productSkus.deletedAt)),
    )
    .where(and(inArray(products.id, ids), eq(products.enabled, true)))
    .groupBy(products.id, products.price, products.originalPrice, products.hasMultipleSkus);
  return rows.map(({ maxStock, ...row }) => ({ ...row, availability: availability(maxStock) }));
}

// The active database object is part of the cache scope, so disposable test DBs
// and a reconnection cannot inherit another database's cached public projection.
let cache:
  | { db: Database; batch: ReturnType<typeof createLiveCommerceBatcher<LiveCommerce>> }
  | undefined;
export async function readLiveCommerce(input: number[]): Promise<LiveCommerce[]> {
  if (
    !Array.isArray(input) ||
    input.length > 1000 ||
    !Array.from(input).every((id) => Number.isSafeInteger(id) && id > 0 && id <= 2147483647)
  )
    throw Error("Invalid product IDs");
  if (!input.length) return [];
  const db = getDatabase();
  if (cache?.db !== db)
    cache = { db, batch: createLiveCommerceBatcher((ids) => readDisplayRows(db, ids)) };
  return cache.batch.read(input);
}
