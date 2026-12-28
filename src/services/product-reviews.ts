"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { positiveId } from "@/modules/cart/rules";
import { lockReviewOrder } from "@/modules/reviews/access";
import { productReviewInput, reviewAuthor } from "@/modules/reviews/rules";
import {
  normalizeReviewPhoto,
  reviewPhotoFiles,
  storeReviewPhotos,
  discardReviewPhotos,
} from "@/modules/reviews/photo-media";
import { productReviews, orderItems, products } from "@/lib/schema";
import { createPaginationMeta } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { ProductReview } from "@/types/product-review";
import { and, desc, eq, isNotNull, exists, SQL, sql } from "drizzle-orm";
import { revalidateProductReviews } from "@/modules/storefront/product-revalidation";
import { revalidatePath } from "next/cache";

function publicProductReviewFilter(productId: number) {
  return and(
    eq(productReviews.productId, productId),
    eq(productReviews.visible, true),
    exists(
      getDatabase()
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, productId), eq(products.enabled, true))),
    ),
  );
}

/**
 * 统计指定商品的评价相关数量
 */
export async function countReviews(productId: number) {
  // One SQL snapshot keeps total, rating buckets and positive rate consistent
  // when approval/withdrawal happens concurrently, rather than reading three times.
  const groupedRatings = await getDatabase()
    .select({ rating: productReviews.rating, value: sql<number>`count(*)` })
    .from(productReviews)
    .where(publicProductReviewFilter(productId))
    .groupBy(productReviews.rating);
  const ratingsMap: Record<number, number> = {};
  let totalCount = 0,
    positiveCount = 0;
  for (const { rating, value } of groupedRatings) {
    const count = Number(value);
    ratingsMap[rating] = count;
    totalCount += count;
    if (rating >= 3) positiveCount += count;
  }
  const positiveRate =
    totalCount > 0 ? Math.floor((positiveCount / totalCount) * 10000) / 100 : 100;

  return {
    totalCount,
    ratingsMap,
    positiveCount,
    positiveRate,
  };
}

interface ReviewsRequest extends PageRequest {
  productId: number;
  rating?: number;
  onlyWithPhotos?: boolean;
}

/**
 * 查询指定商品的评价数据
 */
export async function findReviews(request: ReviewsRequest): Promise<Page<ProductReview>> {
  // 构建查询条件
  const filters: SQL[] = [];
  const visible = publicProductReviewFilter(request.productId);
  if (visible) filters.push(visible);
  if (request.rating) {
    filters.push(eq(productReviews.rating, request.rating));
  }
  if (request.onlyWithPhotos) {
    filters.push(isNotNull(productReviews.photoUrls));
  }
  const conditions = and(...filters);

  // 查询总数量
  const total = await getDatabase().$count(productReviews, conditions);

  // 计算分页参数
  const { page, size, offset, pages } = createPaginationMeta(request, total);

  // 查询评价数据
  const list = await getDatabase().query.productReviews.findMany({
    with: {
      user: {
        columns: {
          id: true,
          avatarUrl: true,
          name: true,
          phone: true,
        },
      },
    },
    where: conditions,
    orderBy: desc(productReviews.id),
    limit: size,
    offset,
  });

  return {
    page,
    size,
    pages,
    total,
    data: list.map(({ user, id, rating, content, photoUrls, createdAt, isAnonymous }) => ({
      id,
      rating,
      content,
      photoUrls: photoUrls ?? [],
      createdAt,
      user: reviewAuthor(isAnonymous, user),
    })),
  };
}

interface CreateProductReviewRequest {
  rating: number;
  content?: string;
  isAnonymous: boolean;
}

/**
 * 创建商品评价
 */
export async function createProductReview(
  orderId: number,
  productId: number,
  request: CreateProductReviewRequest,
  photoForm?: FormData,
): Promise<Result<void>> {
  const userId = await requireUserId();

  const parsed = productReviewInput.safeParse(request);
  if (
    !parsed.success ||
    !positiveId.safeParse(orderId).success ||
    !positiveId.safeParse(productId).success
  )
    return Result.fail("评价信息无效");
  let files: File[];
  try {
    files = reviewPhotoFiles(photoForm);
  } catch (error) {
    return Result.fail(error instanceof Error ? error.message : "review_photo_invalid");
  }
  const result = await getDatabase()
    .transaction(async (tx) => {
      if (!(await lockReviewOrder(tx, orderId, userId))) return Result.fail("订单不存在或尚未完成");
      const item = await tx.query.orderItems.findFirst({
        columns: { id: true },
        where: and(eq(orderItems.orderId, orderId), eq(orderItems.productId, productId)),
      });
      if (!item) return Result.fail("订单中没有该商品");
      const existing = await tx.query.productReviews.findFirst({
        columns: { id: true },
        where: and(eq(productReviews.orderId, orderId), eq(productReviews.productId, productId)),
      });
      if (existing) return Result.fail("该商品已评价");
      const photos: Awaited<ReturnType<typeof normalizeReviewPhoto>>[] = [];
      try {
        for (const file of files) photos.push(await normalizeReviewPhoto(file));
      } catch {
        return Result.fail("review_photo_invalid");
      }
      const [created] = await tx
        .insert(productReviews)
        .values({
          ...parsed.data,
          userId,
          orderId,
          productId,
          visible: true,
        })
        .$returningId();
      if (photos.length) {
        const files = await storeReviewPhotos(created.id, photos);
        try {
          await tx
            .update(productReviews)
            .set({ photoUrls: files.urls })
            .where(eq(productReviews.id, created.id));
        } catch (error) {
          await discardReviewPhotos(files.keys);
          throw error;
        }
      }
      return Result.ok<void>();
    })
    .catch(() => Result.fail("review_photo_storage"));
  if (result.ok) {
    revalidateProductReviews();
    revalidatePath("/orders/reviews");
    revalidatePath(`/orders/reviews/${orderId}`);
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}
