"use server";
import { requireUserId } from "@/modules/auth/session";

import { OrderStatus } from "@/enums/order";
import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { getOrderQueue } from "@/jobs/queues/order";
import { getDatabase } from "@/infrastructure/database";

import { Result } from "@/lib/result";
import { orderEvents, orderItems, orders } from "@/lib/schema";
import { createPaginationMeta, maskPhone } from "@/lib/utils";

import { cancelOrderTransaction } from "@/modules/orders/cancel";
import { Page, PageRequest } from "@/types/common";
import { Order } from "@/types/order";
import { and, desc, eq, like, or, SQL } from "drizzle-orm";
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
    const orderId = await placeOrder(getDatabase(), userId, addressId, parsed.data);
    // 加入队列，超时未支付自动取消订单
    try {
      await getOrderQueue().add(
        "cancelOrder",
        { orderId },
        {
          delay,
          attempts: 3,
          backoff: { type: "exponential", delay: 1000 },
        },
      );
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
export async function findOrder(id: number): Promise<Order> {
  const userId = await requireUserId();

  const order = await getDatabase().query.orders.findFirst({
    with: {
      items: true,
    },
    where: and(eq(orders.id, id), eq(orders.userId, userId)),
  });

  if (!order) {
    notFound();
  }

  // 手机号脱敏
  order.recipientPhone = maskPhone(order.recipientPhone);

  return order;
}

interface OrdersRequest extends PageRequest {
  keyword: string;
  status: OrderStatus;
}

/**
 * 查询订单列表
 */
export async function findOrders(request: Partial<OrdersRequest> = {}): Promise<Page<Order>> {
  const userId = await requireUserId();

  const conditions = getSearchConditions(request, userId);

  // 查询总数量
  const totalQuery = await getDatabase()
    .select({
      id: orders.id,
    })
    .from(orders)
    .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
    .where(conditions)
    .groupBy(orders.id);
  const total = totalQuery.length;

  // 计算分页参数
  const { page, size, offset, pages } = createPaginationMeta(request, total);

  // 查询订单数据
  const list = await getDatabase()
    .select({
      order: orders,
    })
    .from(orders)
    .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
    .where(conditions)
    .groupBy(orders.id)
    .orderBy(desc(orders.createdAt))
    .limit(size)
    .offset(offset);

  // 查询订单子项
  const list1 = await Promise.all(
    list.map(async ({ order }) => {
      const items = await getDatabase().query.orderItems.findMany({
        where: eq(orderItems.orderId, order.id),
      });

      return {
        ...order,
        items,
      };
    }),
  );

  return {
    total,
    page,
    size,
    pages,
    data: list1,
  };
}

function getSearchConditions(request: Partial<OrdersRequest>, userId: number) {
  const filters: SQL[] = [];

  filters.push(eq(orders.userId, userId));
  if (request.status) {
    filters.push(eq(orders.status, request.status));
  }
  if (request.keyword) {
    const keywordLike = `%${request.keyword}%`;
    filters.push(
      or(
        like(orders.orderNumber, keywordLike),
        like(orderItems.productName, keywordLike),
        like(orderItems.skuName, keywordLike),
      )!,
    );
  }

  return and(...filters);
}

export async function cancelOrder(id: number) {
  const userId = await requireUserId();

  const changed = await cancelOrderTransaction(getDatabase(), id, { userId });
  revalidatePath("/orders");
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
