import { OrderStatus } from "@/enums/order";
import { assertLineSchema } from "../cart/schema-readiness";
import { orderItems, orders } from "@/lib/schema";
import { createPaginationMeta, maskPhone } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { Order } from "@/types/order";
import { and, count, inArray, desc, eq, like, or, SQL, isNull, sql } from "drizzle-orm";
import { activeOwnedAfterSaleOrders } from "@/modules/after-sales/repository";
import type { Database } from "@/infrastructure/database";
import { positiveId } from "../cart/rules";

// Direct owner access includes hidden orders. Mutations still lock and recheck.
function ownedOrder(userId: number, id: number) {
  return and(eq(orders.id, id), eq(orders.userId, userId));
}

export async function hasOwnedOrder(db: Database, userId: number, id: number) {
  if (!positiveId.safeParse(id).success) return false;
  return Boolean(
    await db.query.orders.findFirst({ columns: { id: true }, where: ownedOrder(userId, id) }),
  );
}

export async function readOwnedPaymentStatus(db: Database, userId: number, id: number) {
  if (!positiveId.safeParse(id).success) return null;
  return (
    (await db.query.orders.findFirst({
      columns: { status: true, paymentTime: true, paymentMethod: true },
      where: ownedOrder(userId, id),
    })) ?? null
  );
}

export async function readOrder(db: Database, userId: number, id: number): Promise<Order | null> {
  if (!positiveId.safeParse(id).success) return null;
  await assertLineSchema(db, "order_items");
  const order = await db.query.orders.findFirst({
    with: {
      items: true,
    },
    where: ownedOrder(userId, id),
  });

  if (!order) {
    return null;
  }

  order.items.sort((a, b) => a.id - b.id);
  // 手机号脱敏
  order.recipientPhone = maskPhone(order.recipientPhone);

  // A hidden order is still readable by its owner by direct link, retaining
  // lawful access to receipts and after-sales. Only buyer browsing is hidden.
  const active = await activeOwnedAfterSaleOrders(db, userId, [order.id]);
  return { ...order, afterSaleActive: active.has(order.id) };
}

export interface OrdersRequest extends PageRequest {
  keyword: string;
  status: OrderStatus;
}

/**
 * 查询订单列表
 */
export async function readOrders(
  db: Database,
  userId: number,
  request: Partial<OrdersRequest> = {},
): Promise<Page<Order>> {
  await assertLineSchema(db, "order_items");
  const conditions = buildOwnedOrderSearchConditions(request, userId);

  // 查询总数量
  const [{ total }] = await db.select({ total: count() }).from(orders).where(conditions);

  // 计算分页参数
  const meta = createPaginationMeta(request, total);
  const { size, pages } = meta;
  // Hiding the final row on a later page must not strand the customer on an
  // empty page while earlier visible orders still exist.
  const page = Math.max(1, Math.min(meta.page, pages || 1));
  const offset = (page - 1) * size;

  // 查询订单数据
  const list = await db
    .select({
      order: orders,
    })
    .from(orders)
    .where(conditions)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(size)
    .offset(offset);

  // 查询订单子项
  const items = list.length
    ? await db
        .select()
        .from(orderItems)
        .where(
          inArray(
            orderItems.orderId,
            list.map(({ order }) => order.id),
          ),
        )
    : [];
  // Frozen native order items can carry large JSON. Scope remains the
  // already-paginated, authenticated list of order IDs.
  items.sort((a, b) => a.id - b.id);
  const grouped = Object.groupBy(items, (item) => item.orderId);
  const active = await activeOwnedAfterSaleOrders(
    db,
    userId,
    list.map(({ order }) => order.id),
  );
  return {
    total,
    page,
    size,
    pages,
    data: list.map(({ order }) => ({
      ...order,
      recipientPhone: maskPhone(order.recipientPhone),
      items: grouped[order.id] ?? [],
      afterSaleActive: active.has(order.id),
    })),
  };
}
function buildOwnedOrderSearchConditions(request: Partial<OrdersRequest>, userId: number) {
  const filters: SQL[] = [];

  filters.push(eq(orders.userId, userId), isNull(orders.buyerHiddenAt));
  const status = Object.values(OrderStatus).find((value) => value === request?.status);
  if (status) filters.push(eq(orders.status, status));
  const keyword = typeof request?.keyword === "string" ? request.keyword.trim().slice(0, 100) : "";
  if (keyword) {
    const keywordLike = `%${keyword}%`;
    const itemMatches = or(
      like(orderItems.productName, keywordLike),
      like(orderItems.skuName, keywordLike),
    );
    filters.push(
      or(
        like(orders.orderNumber, keywordLike),
        sql`exists (
          select 1 from ${orderItems}
          where ${orderItems.orderId} = ${orders.id} and ${itemMatches}
        )`,
      )!,
    );
  }

  return and(...filters);
}
