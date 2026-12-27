import { OrderStatus } from "@/enums/order";
import type { Database } from "@/infrastructure/database";
import { orders, orderEvents, orderItems, orderFulfillmentEvents } from "@/lib/schema";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { hasNativeLocalTest } from "@/modules/customization/native-local-test";
import { activeAfterSale } from "@/modules/after-sales/repository";
import {
  simulatedCarrier,
  simulatedPaymentReference,
  type AuthorizeSimulatedReceipt,
} from "./simulation-fulfillment";

export function confirmReceipt(
  database: Database,
  userId: number,
  id: number,
  authorizeSimulatedReceipt?: AuthorizeSimulatedReceipt,
) {
  return database.transaction(async (tx) => {
    const [current] = await tx
      .select({
        id: orders.id,
        status: orders.status,
        amount: orders.payableAmount,
        paymentMethod: orders.paymentMethod,
        paymentTime: orders.paymentTime,
        paymentReference: orders.paymentOrderNumber,
        company: orders.expressCompany,
        tracking: orders.expressNumber,
      })
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.userId, userId)))
      .for("update");
    if (!current || current.status !== OrderStatus.PENDING_DELIVERY || !current.paymentTime)
      return false;
    const lines = await tx
      .select({ lineKey: orderItems.lineKey, customization: orderItems.customization })
      .from(orderItems)
      .where(eq(orderItems.orderId, id))
      .for("share");
    if (
      simulatedPaymentReference(current.paymentReference) ||
      lines.some((line) => hasNativeLocalTest(line.customization))
    ) {
      if (
        !current.company?.trim() ||
        !current.tracking?.trim() ||
        !(await authorizeSimulatedReceipt?.(tx, current, lines)) ||
        (await activeAfterSale(tx, id))
      )
        return false;
      // Simulated shipments can use merchant-entered values. Trust only the
      // exact saved shipment audit, not a tracking format or client claim.
      // This also preserves previously recorded virtual-carrier shipments.
      const [shipment] = await tx
        .select({
          company: orderFulfillmentEvents.expressCompany,
          tracking: orderFulfillmentEvents.expressNumber,
        })
        .from(orderFulfillmentEvents)
        .where(
          and(
            eq(orderFulfillmentEvents.orderId, id),
            eq(orderFulfillmentEvents.previousStatus, OrderStatus.PENDING_SHIPPING),
            eq(orderFulfillmentEvents.nextStatus, OrderStatus.PENDING_DELIVERY),
          ),
        )
        .orderBy(desc(orderFulfillmentEvents.id))
        .limit(1);
      if (
        !shipment ||
        shipment.company !== current.company ||
        shipment.tracking !== current.tracking
      )
        return false;
    } else if (current.company === simulatedCarrier || current.tracking?.startsWith("SIMULATED-"))
      return false;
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
          isNull(orderEvents.completedAt),
        ),
      );
    if (!event.affectedRows) throw Error("订单出库记录不一致");
    return true;
  });
}
