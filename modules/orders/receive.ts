import { OrderStatus } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import { orders, orderEvents } from "@/lib/schema";
import { and, eq, isNotNull } from "drizzle-orm";

export function confirmReceipt(database: Database, userId: number, id: number) {
  return database.transaction(async (tx) => {
    const [order] = await tx
      .update(orders)
      .set({ status: OrderStatus.COMPLETED })
      .where(
        and(
          eq(orders.id, id),
          eq(orders.userId, userId),
          eq(orders.status, OrderStatus.PENDING_DELIVERY),
          isNotNull(orders.paymentTime),
        ),
      );
    if (!order.affectedRows) return false;
    const [event] = await tx
      .update(orderEvents)
      .set({ completedAt: new Date() })
      .where(
        and(
          eq(orderEvents.orderId, id),
          eq(orderEvents.userId, userId),
          isNotNull(orderEvents.shippedAt),
        ),
      );
    if (!event.affectedRows) throw Error("订单出库记录不一致");
    return true;
  });
}
