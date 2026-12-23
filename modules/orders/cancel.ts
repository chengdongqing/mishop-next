import { OrderStatus } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import { orderEvents, orderItems, orders, productSkus } from "@/lib/schema";
import { and, eq, inArray, sql } from "drizzle-orm";

export function cancelOrderTransaction(
  database: Database,
  id: number,
  source: { userId: number } | { timeout: true },
) {
  return database.transaction(async (tx) => {
    const condition =
      "userId" in source
        ? and(
            eq(orders.userId, source.userId),
            inArray(orders.status, [
              OrderStatus.PENDING_PAYMENT,
              OrderStatus.PENDING_PACKING,
              OrderStatus.PENDING_SHIPPING,
              OrderStatus.PENDING_DELIVERY,
            ]),
          )
        : eq(orders.status, OrderStatus.PENDING_PAYMENT);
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
    return true;
  });
}
