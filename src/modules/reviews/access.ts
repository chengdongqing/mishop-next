import { and, eq } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import { orders } from "@/lib/schema";
import { OrderStatus } from "@/enums/order";

export function reviewableOrder(orderId: number, userId: number) {
  return and(
    eq(orders.id, orderId),
    eq(orders.userId, userId),
    eq(orders.status, OrderStatus.COMPLETED),
  );
}

export async function lockReviewOrder(tx: Transaction, orderId: number, userId: number) {
  const [order] = await tx
    .select({ isReviewed: orders.isReviewed })
    .from(orders)
    .where(reviewableOrder(orderId, userId))
    .for("update");
  return order;
}
