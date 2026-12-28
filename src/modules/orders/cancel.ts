import { publishRealtime } from "@/infrastructure/realtime";
import { releaseFlashReservation } from "@/modules/flash-sale/order";
import { OrderStatus } from "@/enums/order";
import { paymentTimeoutMinutes } from "@/infrastructure/config";
import type { Database, Transaction } from "@/infrastructure/database";
import {
  orderEvents,
  orderItems,
  orders,
  productSkus,
  adminReaders,
  orderFulfillmentEvents,
} from "@/lib/schema";
import { skuQuantities } from "../cart/rules";
import { and, eq, isNull, sql } from "drizzle-orm";

export type CancellationSource = { userId: number } | { timeout: true } | { adminId: number };
type LockPayment = (
  tx: Transaction,
  orderId: number,
) => Promise<false | (() => Promise<void>) | undefined>;

export async function cancelOrderTransaction(
  database: Database,
  id: number,
  source: CancellationSource,
  lockPayment: LockPayment,
) {
  const changed = await database.transaction(async (tx) => {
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
    // Same lock order as verified payment settlement: order, then attempt.
    const [current] = await tx
      .select({
        id: orders.id,
        userId: orders.userId,
        status: orders.status,
        paymentTime: orders.paymentTime,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.id, id))
      .for("update");
    if (
      !current ||
      current.status !== OrderStatus.PENDING_PAYMENT ||
      current.paymentTime ||
      ("userId" in source && current.userId !== source.userId) ||
      ("timeout" in source &&
        (!current.createdAt ||
          current.createdAt.getTime() + paymentTimeoutMinutes() * 60000 > Date.now()))
    )
      return false;
    const releasePayment = await lockPayment(tx, id);
    if (releasePayment === false) return false;
    const [result] = await tx
      .update(orders)
      .set({ status: OrderStatus.CANCELED })
      .where(and(eq(orders.id, id), condition, isNull(orders.paymentTime)));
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
    for (const [skuId, quantity] of [...skuQuantities(items)].sort(([a], [b]) => a - b)) {
      const [stock] = await tx
        .update(productSkus)
        .set({ stocks: sql`${productSkus.stocks} + ${quantity}` })
        .where(eq(productSkus.id, skuId));
      if (!stock.affectedRows) throw new Error("库存归还失败");
    }
    await releaseFlashReservation(tx, id);
    await releasePayment?.();
    if ("adminId" in source)
      await tx.insert(orderFulfillmentEvents).values({
        orderId: id,
        actorId: source.adminId,
        previousStatus: OrderStatus.PENDING_PAYMENT,
        nextStatus: OrderStatus.CANCELED,
      });
    return true;
  });
  if (changed) {
    await Promise.all([
      publishRealtime({ topic: "storefront" }),
      publishRealtime({ topic: "overview" }),
    ]);
  }
  return changed;
}
