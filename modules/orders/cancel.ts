import { OrderStatus } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import {
  orderEvents,
  orderItems,
  orders,
  productSkus,
  adminReaders,
  orderFulfillmentEvents,
} from "@/lib/schema";
import { and, eq, sql } from "drizzle-orm";

export function cancelOrderTransaction(
  database: Database,
  id: number,
  source: { userId: number } | { timeout: true } | { adminId: number },
) {
  return database.transaction(async (tx) => {
    if ("adminId" in source) {
      const [grant] = await tx
        .select({ allowed: adminReaders.canCloseOrders })
        .from(adminReaders)
        .where(eq(adminReaders.userId, source.adminId))
        .for("share");
      if (!grant?.allowed) return false;
    }
    // A paid order needs an explicit after-sales/refund workflow rather than stock return without refund.
    const condition = and(
      eq(orders.status, OrderStatus.PENDING_PAYMENT),
      "userId" in source ? eq(orders.userId, source.userId) : undefined,
    );
    const [result] = await tx
      .update(orders)
      .set({ status: OrderStatus.CANCELED })
      .where(and(eq(orders.id, id), condition));
    if (!result.affectedRows) return false;
    const [event] = await tx
      .update(orderEvents)
      .set({ canceledAt: new Date() })
      .where(eq(orderEvents.orderId, id));
    if (!event.affectedRows) throw new Error("订单事件不存在");
    const items = await tx
      .select({ skuId: orderItems.skuId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, id))
      .orderBy(orderItems.skuId);
    for (const item of items) {
      const [stock] = await tx
        .update(productSkus)
        .set({ stocks: sql`${productSkus.stocks} + ${item.quantity}` })
        .where(eq(productSkus.id, item.skuId));
      if (!stock.affectedRows) throw new Error("库存归还失败");
    }
    if ("adminId" in source)
      await tx.insert(orderFulfillmentEvents).values({
        orderId: id,
        actorId: source.adminId,
        previousStatus: OrderStatus.PENDING_PAYMENT,
        nextStatus: OrderStatus.CANCELED,
      });
    return true;
  });
}
