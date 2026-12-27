import { OrderStatus, PaymentMethod } from "@/enums/order";
import type { Database, Transaction } from "@/infrastructure/database";

import { orders, orderEvents } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
/** Synthetic transition for isolated order/POD tests. Production settlement uses the payment ledger. */
export function confirmPaidTransaction(
  database: Database,
  id: number,
  paymentMethod: PaymentMethod,
  afterPaid?: (tx: Transaction) => Promise<unknown>,
) {
  if (process.env.NODE_ENV !== "test") throw new Error("Synthetic payment transition is test-only");
  return database.transaction(async (tx) => {
    const paymentTime = new Date();

    // 更新订单信息
    const [result] = await tx
      .update(orders)
      .set({
        status: OrderStatus.PENDING_PACKING,
        paymentMethod,
        paymentTime,
      })
      .where(and(eq(orders.id, id), eq(orders.status, OrderStatus.PENDING_PAYMENT)));
    if (!result.affectedRows) return false;

    // 记录订单日志
    const [event] = await tx
      .update(orderEvents)
      .set({
        paymentAt: paymentTime,
      })
      .where(eq(orderEvents.orderId, id));

    if (!event.affectedRows) throw new Error("订单事件不存在");
    if (afterPaid) await afterPaid(tx);
    return true;
  });
}
