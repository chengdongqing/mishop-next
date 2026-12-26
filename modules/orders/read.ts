import { OrderStatus } from "@/enums/order";
import { assertLineSchema } from "../cart/schema-readiness";
import { afterSaleRequests, orderItems, orders } from "@/lib/schema";
import { createPaginationMeta, maskPhone } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { Order } from "@/types/order";
import { and, countDistinct, inArray, desc, eq, like, or, SQL, isNull } from "drizzle-orm";
import { activeStates } from "@/modules/after-sales/states";
import type { Database } from "@/infrastructure/database";
export async function readOrder(db: Database, userId: number, id: number): Promise<Order | null> {
  await assertLineSchema(db, "order_items");
  const order = await db.query.orders.findFirst({
    with: {
      items: true,
    },
    where: and(eq(orders.id, id), eq(orders.userId, userId)),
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
  const [{ total }] = await db
    .select({ total: countDistinct(orders.id) })
    .from(orders)
    .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
    .where(conditions);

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
    .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
    .where(conditions)
    .groupBy(orders.id)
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

/** One owner-scoped batch; do not disclose request contents or identifiers. */
async function activeOwnedAfterSaleOrders(db: Database, userId: number, orderIds: number[]) {
  if (!orderIds.length) return new Set<number>();
  const rows = await db
    .selectDistinct({ orderId: afterSaleRequests.orderId })
    .from(afterSaleRequests)
    .where(
      and(
        eq(afterSaleRequests.userId, userId),
        inArray(afterSaleRequests.orderId, orderIds),
        inArray(afterSaleRequests.state, activeStates),
      ),
    );
  return new Set(rows.map((row) => row.orderId));
}
