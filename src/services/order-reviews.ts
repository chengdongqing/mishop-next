"use server";
import { notFound } from "next/navigation";
import { positiveId } from "@/modules/cart/rules";
import { lockReviewOrder, reviewableOrder } from "@/modules/reviews/access";
import { orderReviewInput } from "@/modules/reviews/rules";
import { requireUserId } from "@/modules/auth/session";

import { OrderStatus } from "@/enums/order";
import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { orderItems, orderReviews, orders, productReviews } from "@/lib/schema";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/**
 * 查询所有待评价的订单
 */
export async function findPendingReviewOrders() {
  const userId = await requireUserId();

  // 查询最后10条完成且未评价的订单
  const list = await getDatabase().query.orders.findMany({
    columns: {
      id: true,
      orderNumber: true,
      createdAt: true,
      payableAmount: true,
    },
    with: {
      items: {
        columns: {
          id: true,
          pictureUrl: true,
          productName: true,
          skuName: true,
        },
      },
    },
    where: and(
      eq(orders.userId, userId),
      eq(orders.status, OrderStatus.COMPLETED),
      eq(orders.isReviewed, false),
      isNull(orders.buyerHiddenAt),
    ),
    orderBy: desc(orders.createdAt),
    limit: 10,
  });
  return list.map((order) => ({ ...order, items: order.items.sort((a, b) => b.id - a.id) }));
}

/**
 * 查询订单评价信息
 */
export async function findOrderReview(id: number) {
  const userId = await requireUserId();

  if (!positiveId.safeParse(id).success) notFound();
  const db = getDatabase();
  const order = await db.query.orders.findFirst({
    columns: { id: true },
    where: reviewableOrder(id, userId),
  });
  if (!order) notFound();
  const [orderReview, products, reviews] = await Promise.all([
    db.query.orderReviews.findFirst({
      where: and(eq(orderReviews.userId, userId), eq(orderReviews.orderId, id)),
    }),
    db.query.orderItems.findMany({ where: eq(orderItems.orderId, id) }),
    db.query.productReviews.findMany({
      where: and(eq(productReviews.orderId, id), eq(productReviews.userId, userId)),
    }),
  ]);
  const byProduct = new Map(reviews.map((r) => [r.productId, r]));
  const unique = new Map<number, (typeof products)[number]>();
  for (const product of products.sort((a, b) => b.id - a.id)) {
    if (!unique.has(product.productId)) unique.set(product.productId, product);
  }
  const items = [...unique.values()].map((product) => {
    const review = byProduct.get(product.productId);
    return {
      id: product.productId,
      name: product.productName,
      pictureUrl: product.pictureUrl,
      rating: review?.rating,
      content: review?.content,
      photoUrls: review?.photoUrls,
      isAnonymous: review?.isAnonymous,
    };
  });
  return { orderReview, items };
}

interface CreateOrderReviewRequest {
  packagingRating: number;
  speedRating: number;
  serviceRating: number;
  content?: string;
  photoUrls?: string[];
  isAnonymous: boolean;
}

/**
 * 创建订单评价
 */
export async function createOrderReview(
  orderId: number,
  request: CreateOrderReviewRequest,
): Promise<Result<void>> {
  const userId = await requireUserId();

  const parsed = orderReviewInput.safeParse(request);
  if (!parsed.success || !positiveId.safeParse(orderId).success) return Result.fail("评价信息无效");
  const result = await getDatabase().transaction(async (tx) => {
    const order = await lockReviewOrder(tx, orderId, userId);
    if (!order) return Result.fail("订单不存在或尚未完成");
    if (
      order.isReviewed ||
      (await tx.query.orderReviews.findFirst({ where: eq(orderReviews.orderId, orderId) }))
    )
      return Result.fail("该订单已评价");
    await tx.insert(orderReviews).values({ ...parsed.data, userId, orderId });
    await tx.update(orders).set({ isReviewed: true }).where(reviewableOrder(orderId, userId));
    return Result.ok<void>();
  });
  if (result.ok) revalidatePath("/orders/reviews");
  return result;
}
