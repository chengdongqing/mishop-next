import "server-only";
import { and, count, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { OrderStatus } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import { orders, favoriteProducts, afterSaleRequests } from "@/lib/schema";
import { activeStates } from "@/modules/after-sales/states";

const countWhere = (condition: SQL | undefined) => count(sql`case when ${condition} then 1 end`);

export async function readAccountSummary(db: Database, userId: number) {
  const [[counts], favoriteCount, afterSaleCount] = await Promise.all([
    db
      .select({
        pendingPaymentCount: countWhere(eq(orders.status, OrderStatus.PENDING_PAYMENT)),
        pendingShipmentCount: countWhere(
          inArray(orders.status, [OrderStatus.PENDING_PACKING, OrderStatus.PENDING_SHIPPING]),
        ),
        pendingDeliveryCount: countWhere(eq(orders.status, OrderStatus.PENDING_DELIVERY)),
        pendingReviewCount: countWhere(
          and(eq(orders.status, OrderStatus.COMPLETED), eq(orders.isReviewed, false)),
        ),
      })
      .from(orders)
      .where(and(eq(orders.userId, userId), isNull(orders.buyerHiddenAt))),
    db.$count(favoriteProducts, eq(favoriteProducts.userId, userId)),
    db.$count(
      afterSaleRequests,
      and(eq(afterSaleRequests.userId, userId), inArray(afterSaleRequests.state, activeStates)),
    ),
  ]);
  return { ...counts, favoriteCount, afterSaleCount };
}
