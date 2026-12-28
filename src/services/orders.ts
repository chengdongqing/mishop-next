"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import {
  attachEffectPreview,
  effectPreviewUrls,
} from "@/modules/customization/effect-preview-repository";
import { readOrder, readOrders, type OrdersRequest } from "@/modules/orders/read";
import { requireUserId } from "@/modules/auth/session";

import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { scheduleCancellation } from "@/jobs/queues/schedule";
import { getDatabase } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import { admitFlash } from "@/modules/flash-sale/admission";

import { Result } from "@/lib/result";
import { orderEvents } from "@/lib/schema";

import { confirmReceipt } from "@/modules/orders/receive";
import { hideOwnedOrder, orderHideFailed } from "@/modules/orders/hide";
import { verifiedSimulatedOrder } from "@/modules/payments/simulation";
import { cancelOrderSafely } from "@/modules/payments/service";
import { and, eq } from "drizzle-orm";
import { buyerCustomization } from "@/modules/cart/customization";
import { readCart, readCheckout } from "@/modules/cart/read";
import { checkoutFailureMessage, checkoutPromotionFailure } from "@/modules/cart/checkout-feedback";
import { headers } from "next/headers";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";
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
    if (!checkout) {
      const reason = parsed.data.some((line) => line.flashItemId)
        ? checkoutPromotionFailure(await readCart(database, userId), parsed.data)
        : undefined;
      throw new CartError(reason ?? "购物车已变化，请重新结算");
    }
    if (
      checkout.products.some((line) => !!line.flashItemId) &&
      !(await admitFlash(getRedis(), userId))
    )
      throw new CartError("抢购请求较多，请稍后重试");
    if (checkout.products.some((line) => !!line.lineKey)) {
      const config = nativeCheckoutConfig();
      if (
        !config ||
        (config.mode === "local_development" &&
          !nativeCheckoutRequestAllowed(config, await headers()))
      )
        throw new CartError("个性化结算暂未开放");
    }
    const approved = await approveCartCustomization(checkout.products, userId);
    const orderId = await placeOrder(database, userId, addressId, parsed.data, approved);
    // 加入队列，超时未支付自动取消订单
    try {
      if (!(await scheduleCancellation(orderId, delay)))
        console.warn("超时任务暂未确认，等待 Worker 补查", orderId);
    } catch {
      console.error("超时任务入队失败，等待 Worker 补查", orderId);
    }

    return Result.ok(orderId);
  } catch (err) {
    if (err instanceof CartError) return Result.fail(checkoutFailureMessage(err.message));
    // Driver errors may contain bound order and customer information.
    console.error("创建订单失败");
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
  const urls = await effectPreviewUrls("orders", userId, order.items);
  return {
    ...order,
    items: order.items.map((line) => buyerCustomization(attachEffectPreview(line, urls))),
  };
}
export async function findOrders(request: Partial<OrdersRequest> = {}) {
  const userId = await requireUserId();
  const result = await readOrders(getDatabase(), userId, request);
  const urls = await effectPreviewUrls(
    "orders",
    userId,
    result.data.flatMap((order) => order.items),
  );
  return {
    ...result,
    data: result.data.map((order) => ({
      ...order,
      items: order.items.map((line) => buyerCustomization(attachEffectPreview(line, urls))),
    })),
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

/** Remove an eligible order from the signed-in buyer's own browsing list. */
export async function hideBuyerOrder(id: number): Promise<Result<void>> {
  const userId = await requireUserId();
  try {
    const result = await hideOwnedOrder(getDatabase(), userId, id);
    if (result.ok) {
      revalidatePath("/orders");
      revalidatePath("/orders/reviews");
      revalidatePath("/user");
    }
    return result;
  } catch {
    return Result.fail(orderHideFailed);
  }
}

/**
 * 查询订单事件数据
 */
export async function findOrderEvents(id: number) {
  const userId = await requireUserId();

  if (!positiveId.safeParse(id).success) return undefined;
  return getDatabase().query.orderEvents.findFirst({
    where: and(eq(orderEvents.orderId, id), eq(orderEvents.userId, userId)),
  });
}

export async function receiveOrder(id: number) {
  const userId = await requireUserId();
  if (!positiveId.safeParse(id).success) return false;
  const request = await headers();
  const changed = await confirmReceipt(getDatabase(), userId, id, (tx, order, lines) =>
    verifiedSimulatedOrder(tx, order, lines, request),
  );
  if (changed) {
    revalidatePath("/orders");
    revalidatePath("/orders/" + id);
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/" + id);
    await publishRealtime({ topic: "overview" });
  }
  return changed;
}
