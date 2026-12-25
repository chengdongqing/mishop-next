import { OrderStatus, PaymentMethod } from "@/enums/order";
import type { Database, Transaction } from "@/infrastructure/database";

import { orders, orderEvents } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
/**
 * 处理支付成功
 */
/** Legacy demo callback deliberately supplies no production hook. */
export function confirmPayment(database: Database, id: number, paymentMethod: PaymentMethod) {
  if (process.env.NODE_ENV !== "test")
    throw new Error("Unverified payment confirmation is test-only");
  return confirmPaidTransaction(database, id, paymentMethod);
}
/** Internal transaction boundary for a future authenticated payment provider.
 * Callers must verify provider signature, reference and amount BEFORE this
 * method. The demo HTTP route never imports or uses a production hook.
 */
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
