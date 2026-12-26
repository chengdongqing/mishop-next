import { z } from "zod";
import { OrderStatus } from "@/enums/order";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, orders, orderEvents, orderFulfillmentEvents, orderItems } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { activeAfterSale } from "@/modules/after-sales/service";
import { Result } from "@/lib/result";
import { mayProcessSimulationReference } from "@/modules/payments/simulation";
import { hasNativeLocalTest } from "@/modules/customization/native-local-test";
import { hasCompleteRecipient } from "./order-recipient";

const id = z.number().int().positive().safe();
const operation = z.discriminatedUnion("action", [
  z.object({ id, action: z.literal("pack") }),
  z.object({
    id,
    action: z.literal("ship"),
    company: z.string().trim().min(1).max(100),
    tracking: z
      .string()
      .trim()
      .min(3)
      .max(100)
      .regex(/^[a-zA-Z0-9-]+$/),
  }),
]);

export async function fulfillOrder(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = operation.safeParse(input);
  if (!parsed.success) return Result.fail("请核对订单及物流信息");
  const data = parsed.data;
  const previous =
    data.action === "pack" ? OrderStatus.PENDING_PACKING : OrderStatus.PENDING_SHIPPING;
  const next = data.action === "pack" ? OrderStatus.PENDING_SHIPPING : OrderStatus.PENDING_DELIVERY;
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({
        allowed:
          data.action === "pack" ? adminReaders.canFulfillOrders : adminReaders.canShipOrders,
      })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return Result.fail("没有订单履约权限");
    const [order] = await tx
      .select({
        status: orders.status,
        paymentTime: orders.paymentTime,
        paymentReference: orders.paymentOrderNumber,
        recipientName: orders.recipientName,
        recipientPhone: orders.recipientPhone,
        recipientAddress: orders.recipientAddress,
      })
      .from(orders)
      .where(eq(orders.id, data.id))
      .for("update");
    if (!order || order.status !== previous) return Result.fail("订单状态已变化，请刷新后重试");
    if (!order.paymentTime || !mayProcessSimulationReference(order.paymentReference))
      return Result.fail("未确认付款的订单不能履约");
    const lines=await tx.select({customization:orderItems.customization}).from(orderItems).where(eq(orderItems.orderId,data.id)).for("share");
    if (lines.some(line=>hasNativeLocalTest(line.customization))) return Result.fail("本地模拟定制订单不能真实履约或印刷");
    if (data.action === "ship" && !hasCompleteRecipient(order))
      return Result.fail("订单收货信息不完整，不能确认发货");
    if (await activeAfterSale(tx, data.id)) return Result.fail("订单售后处理中，暂不能履约");
    const [event] = await tx
      .select({ packingAt: orderEvents.packingAt, shippedAt: orderEvents.shippedAt })
      .from(orderEvents)
      .where(eq(orderEvents.orderId, data.id))
      .for("update");
    if (
      !event ||
      (data.action === "ship" && !event.packingAt) ||
      (data.action === "pack" && event.packingAt) ||
      event.shippedAt
    )
      return Result.fail("订单事件不一致，请核对后再操作");
    const now = new Date();
    await tx
      .update(orders)
      .set(
        data.action === "pack"
          ? { status: next }
          : { status: next, expressCompany: data.company, expressNumber: data.tracking },
      )
      .where(eq(orders.id, data.id));
    await tx
      .update(orderEvents)
      .set(data.action === "pack" ? { packingAt: now } : { shippedAt: now })
      .where(eq(orderEvents.orderId, data.id));
    await tx.insert(orderFulfillmentEvents).values({
      orderId: data.id,
      actorId,
      previousStatus: previous,
      nextStatus: next,
      expressCompany: data.action === "ship" ? data.company : null,
      expressNumber: data.action === "ship" ? data.tracking : null,
      createdAt: now,
    });
    return Result.ok<void>();
  });
}
