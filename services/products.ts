"use server";
import { getDatabase } from "@/infrastructure/database";
import { products, productSkus, productReviews } from "@/lib/schema";
import type { RecommendedProduct } from "@/types/product";
import { and, eq, gt, sql } from "drizzle-orm";
export async function findRecommendedProducts(limits: number = 10): Promise<RecommendedProduct[]> {
  return getDatabase()
    .select({
      productId: products.id,
      productSlug: products.slug,
      productName: products.name,
      fullName: sql<string>`concat_ws(' ', ${products.name}, ${productSkus.name})`,
      skuId: productSkus.id,
      skuName: productSkus.name,
      pictureUrl: productSkus.pictureUrl,
      price: productSkus.price,
      limits: productSkus.limits,
      reviews: sql<number>`(select count(*) 
            from ${productReviews} 
            where ${productReviews.productId} = ${products.id} 
              and ${productReviews.visible}=true
              and ${productReviews.rating} >= 3)`,
    })
    .from(products)
    .innerJoin(productSkus, eq(products.id, productSkus.productId))
    .where(and(eq(products.enabled, true), gt(productSkus.stocks, 0)))
    .groupBy(productSkus.id)
    .orderBy(sql`rand()`)
    .limit(limits);
}
