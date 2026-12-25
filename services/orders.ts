"use server";
import { readOrder, readOrders, type OrdersRequest } from "@/modules/orders/read";
import { requireUserId } from "@/modules/auth/session";

import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { scheduleCancellation } from "@/jobs/queues/schedule";
import { getDatabase } from "@/infrastructure/database";

import { Result } from "@/lib/result";
import { orderEvents } from "@/lib/schema";

import { confirmReceipt } from "@/modules/orders/receive";
import { cancelOrderSafely } from "@/modules/payments/service";
import { and, eq } from "drizzle-orm";
import { buyerCustomization } from "@/modules/cart/customization";
import { readCheckout } from "@/modules/cart/read";
import { approveCartCustomization } from "@/modules/cart/checkout-policy";
import { placeOrder } from "@/modules/orders/create";
import { CartError, checkoutInput, positiveId } from "@/modules/cart/rules";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";

export async function createOrder(addressId: number, expected: unknown) {
  const userId = await requireUserId();
  const parsed = checkoutInput.safeParse(expected);
  if (!positiveId.safeParse(addressId).success || !parsed.success)
    return Result.fail("结算信息无效，请重新结算");
  try {
    const delay = paymentTimeoutMinutes() * 60000;
    const database = getDatabase();
    const checkout = await readCheckout(database, userId);
    if (!checkout) throw new CartError("购物车已变化，请重新结算");
    const approved = await approveCartCustomization(checkout.products);
    const orderId = await placeOrder(database, userId, addressId, parsed.data, approved);
    // 加入队列，超时未支付自动取消订单
    try {
      if (!(await scheduleCancellation(orderId, delay)))
        console.warn("超时任务暂未确认，等待 Worker 补查", orderId);
    } catch (error) {
      console.error("超时任务入队失败，等待 Worker 补查", orderId, error);
    }

    return Result.ok(orderId);
  } catch (err) {
    if (err instanceof CartError) return Result.fail(err.message);
    console.error("创建订单失败", err);
    return Result.fail("下单失败，请稍后重试");
  }
}
/**
 * 查询订单详情
 */
export async function findOrder(id: number) {
  const userId = await requireUserId();
  const order = await readOrder(getDatabase(), userId, id);
  if (!order) notFound();
  return { ...order, items: order.items.map(buyerCustomization) };
}
export async function findOrders(request: Partial<OrdersRequest> = {}) {
  const userId = await requireUserId();
  const result = await readOrders(getDatabase(), userId, request);
  return {
    ...result,
    data: result.data.map((order) => ({ ...order, items: order.items.map(buyerCustomization) })),
  };
}
export async function cancelOrder(id: number) {
  const userId = await requireUserId();

  if (!positiveId.safeParse(id).success) return false;
  const changed = await cancelOrderSafely(getDatabase(), id, { userId });
  revalidatePath("/orders");
  revalidatePath("/orders/" + id);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return changed;
}

/**
 * 查询订单事件数据
 */
export async function findOrderEvents(id: number) {
  const userId = await requireUserId();

  return getDatabase().query.orderEvents.findFirst({
    where: and(eq(orderEvents.orderId, id), eq(orderEvents.userId, userId)),
  });
}

export async function receiveOrder(id: number) {
  const userId = await requireUserId();
  if (!positiveId.safeParse(id).success) return false;
  const changed = await confirmReceipt(getDatabase(), userId, id);
  if (changed) {
    revalidatePath("/orders");
    revalidatePath("/orders/" + id);
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/" + id);
  }
  return changed;
}
