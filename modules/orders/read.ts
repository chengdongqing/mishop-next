import { OrderStatus } from "@/enums/order";
import { assertLineSchema } from "../cart/schema-readiness";
import { orderItems, orders } from "@/lib/schema";
import { createPaginationMeta, maskPhone } from "@/lib/utils";
import { Page, PageRequest } from "@/types/common";
import { Order } from "@/types/order";
import { and, countDistinct, inArray, desc, eq, like, or, SQL } from "drizzle-orm";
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

  order.items.sort((a,b)=>a.id-b.id);
  // 手机号脱敏
  order.recipientPhone = maskPhone(order.recipientPhone);

  return order;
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
  const conditions = getSearchConditions(request, userId);

  // 查询总数量
  const [{ total }] = await db
    .select({ total: countDistinct(orders.id) })
    .from(orders)
    .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
    .where(conditions);

  // 计算分页参数
  const { page, size, offset, pages } = createPaginationMeta(request, total);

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
  items.sort((a,b)=>a.id-b.id);
  const grouped = Object.groupBy(items, (item) => item.orderId);
  return {
    total,
    page,
    size,
    pages,
    data: list.map(({ order }) => ({
      ...order,
      recipientPhone: maskPhone(order.recipientPhone),
      items: grouped[order.id] ?? [],
    })),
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
