"use server";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { localizedContent } from "@/i18n/localized-content";
import { parseLocale } from "@/i18n/locales";
import { favoriteProducts, productSkus, products } from "@/lib/schema";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/**
 * 添加收藏的商品
 */
export async function addFavoriteProduct(skuId: number) {
  const userId = await requireUserId();

  // 查询商品信息
  const sku = await getDatabase().query.productSkus.findFirst({
    columns: {
      id: true,
      name: true,
      price: true,
      pictureUrl: true,
    },
    with: {
      product: {
        columns: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
    where: and(eq(productSkus.id, skuId), isNull(productSkus.deletedAt)),
  });
  if (!sku || !sku.product) {
    return Result.fail("该商品不存在");
  }

  const { product } = sku;

  // 查询是否已收藏
  const exists = await _existsProduct(userId, product.id);
  if (exists) {
    return Result.fail("该商品已收藏");
  }

  // 保存收藏记录
  await getDatabase().insert(favoriteProducts).values({
    userId,
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    skuId: sku.id,
    skuName: sku.name,
    price: sku.price,
    pictureUrl: sku.pictureUrl,
  });

  revalidatePath("/user/favorites");
  return Result.ok();
}

/**
 * 删除收藏的商品
 */
export async function deleteFavoriteProduct(productId: number) {
  const userId = await requireUserId();

  await getDatabase()
    .delete(favoriteProducts)
    .where(and(eq(favoriteProducts.userId, userId), eq(favoriteProducts.productId, productId)));

  revalidatePath("/user/favorites");

  return Result.ok();
}

/**
 * 查询收藏的商品
 */
export async function findFavoriteProducts(rawLocale?: string) {
  const userId = await requireUserId();

  const rows = await getDatabase()
    .select({
      favorite: favoriteProducts,
      productTranslations: products.translations,
      skuTranslations: productSkus.translations,
    })
    .from(favoriteProducts)
    .leftJoin(
      products,
      and(eq(products.id, favoriteProducts.productId), eq(products.enabled, true)),
    )
    .leftJoin(
      productSkus,
      and(eq(productSkus.id, favoriteProducts.skuId), eq(productSkus.productId, products.id)),
    )
    .where(eq(favoriteProducts.userId, userId));
  const locale = parseLocale(rawLocale);
  // Favorites are snapshots: translate display only and fall back to the stored
  // names if the live product is unavailable or has no translation.
  return rows.map(({ favorite, productTranslations, skuTranslations }) => ({
    ...favorite,
    productName: localizedContent(favorite.productName, productTranslations, "name", locale),
    skuName: localizedContent(favorite.skuName, skuTranslations, "name", locale),
  }));
}

/**
 * 查询指定商品是否已收藏
 */
export async function existsFavoriteProduct(productId: number) {
  const userId = await requireUserId();

  return _existsProduct(userId, productId);
}

/**
 * 是否存在
 */
async function _existsProduct(userId: number, productId: number) {
  const count = await getDatabase().$count(
    favoriteProducts,
    and(eq(favoriteProducts.userId, userId), eq(favoriteProducts.productId, productId)),
  );

  return count > 0;
}
