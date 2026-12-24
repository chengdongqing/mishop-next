"use server";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { positiveId } from "@/modules/cart/rules";
import { lockReviewOrder } from "@/modules/reviews/access";
import { productReviewInput, reviewAuthor } from "@/modules/reviews/rules";
import { productReviews, orderItems } from "@/lib/schema";
import { createPaginationMeta } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { ProductReview } from "@/types/product-review";
import { and, desc, eq, gte, isNotNull, SQL, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/**
 * 统计指定商品的评价相关数量
 */
export async function countReviews(productId: number) {
  // 评价总数
  const totalCount = await getDatabase().$count(
    productReviews,
    and(eq(productReviews.productId, productId), eq(productReviews.visible, true)),
  );

  // 每种评分的数量
  const groupedRatings = await getDatabase()
    .select({
      rating: productReviews.rating,
      value: sql<number>`count(*)`,
    })
    .from(productReviews)
    .where(and(eq(productReviews.productId, productId), eq(productReviews.visible, true)))
    .groupBy(productReviews.rating);
  const ratingsMap = groupedRatings.reduce((acc: Record<number, number>, { rating, value }) => {
    acc[rating] = value;
    return acc;
  }, {});

  // 好评数量
  const positiveCount = await getDatabase().$count(
    productReviews,
    and(
      eq(productReviews.productId, productId),
      eq(productReviews.visible, true),
      gte(productReviews.rating, 3),
    ),
  );

  // 好评率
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
  filters.push(eq(productReviews.productId, request.productId), eq(productReviews.visible, true));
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
  photoUrls?: string[];
  isAnonymous: boolean;
}

/**
 * 创建商品评价
 */
export async function createProductReview(
  orderId: number,
  productId: number,
  request: CreateProductReviewRequest,
): Promise<Result<void>> {
  const userId = await requireUserId();

  const parsed = productReviewInput.safeParse(request);
  if (
    !parsed.success ||
    !positiveId.safeParse(orderId).success ||
    !positiveId.safeParse(productId).success
  )
    return Result.fail("评价信息无效");
  const result = await getDatabase().transaction(async (tx) => {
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
    await tx
      .insert(productReviews)
      .values({ ...parsed.data, userId, orderId, productId, visible: true });
    return Result.ok<void>();
  });
  if (result.ok) revalidatePath("/orders/reviews");
  return result;
}
