import { hasNativeLocalTest } from "@/modules/customization/native-local-test";
import { assertLineSchema } from "@/modules/cart/schema-readiness";
import { OrderStatus } from "@/enums/order";
import { getDatabase } from "@/infrastructure/database";
import { orders, orderItems, orderEvents, orderFulfillmentEvents, users } from "@/lib/schema";
import { and, asc, count, desc, eq, exists, inArray, or, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { maskPhone } from "@/lib/utils";
import { localPaymentSimulationEnabled } from "@/modules/payments/simulation";
import { paymentSchemaPresent } from "@/modules/payments/repository";
import { paymentAttempts, paymentRefunds } from "@/modules/payments/schema";
import { fromMinor } from "@/modules/payments/protocol";
import { orderRecipient } from "./order-recipient";

export function mayProcessOrder(
  grant: { canPack: boolean; canShip: boolean; canClose: boolean },
  status: OrderStatus,
) {
  switch (status) {
    case OrderStatus.PENDING_PAYMENT:
      return grant.canClose;
    case OrderStatus.PENDING_PACKING:
      return grant.canPack;
    case OrderStatus.PENDING_SHIPPING:
      return grant.canShip;
    default:
      return false;
  }
}
export const orderPageSize = 20;
export type AdminOrderSearch = {
  keyword: string;
  customer?: number;
  status?: OrderStatus;
  sort: "created" | "amount" | "quantity";
  direction: "asc" | "desc";
};

export async function readAdminOrders(
  page: number,
  search: AdminOrderSearch,
  callback = "/admin/orders",
) {
  const reader = await requireCatalogReader(callback);
  if (!reader.canReadOrders) forbidden();
  const db = getDatabase();
  await assertLineSchema(db, "order_items");
  const keyword = search.keyword.trim().slice(0, 100);
  const match = keyword
    ? or(
        sql`locate(${keyword}, ${orders.orderNumber}) > 0`,
        sql`locate(${keyword}, ${users.name}) > 0`,
        exists(
          db
            .select({ id: orderItems.id })
            .from(orderItems)
            .where(
              and(
                eq(orderItems.orderId, orders.id),
                or(
                  sql`locate(${keyword}, ${orderItems.productName}) > 0`,
                  sql`locate(${keyword}, ${orderItems.skuName}) > 0`,
                ),
              ),
            ),
        ),
      )
    : undefined;
  const conditions = and(
    match,
    search.status ? eq(orders.status, search.status) : undefined,
    search.customer ? eq(orders.userId, search.customer) : undefined,
  );
  const [{ total }] = await db
    .select({ total: count() })
    .from(orders)
    .leftJoin(users, eq(users.id, orders.userId))
    .where(conditions);
  const current = Math.max(1, Math.min(page, Math.ceil(total / orderPageSize)));
  const direction = search.direction === "asc" ? asc : desc;
  const column =
    search.sort === "amount"
      ? orders.payableAmount
      : search.sort === "quantity"
        ? orders.productsCount
        : orders.createdAt;
  const rows = await db
    .select({
      id: orders.id,
      number: orders.orderNumber,
      userId: orders.userId,
      userName: users.name,
      quantity: orders.productsCount,
      amount: orders.payableAmount,
      status: orders.status,
      paymentMethod: orders.paymentMethod,
      paymentTime: orders.paymentTime,
      simulatedPayment: sql<boolean>`COALESCE(${orders.paymentOrderNumber} LIKE 'SIMULATED-%', FALSE)`,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .leftJoin(users, eq(users.id, orders.userId))
    .where(conditions)
    .orderBy(direction(column), desc(orders.id))
    .limit(orderPageSize)
    .offset((current - 1) * orderPageSize);
  const items = rows.length
    ? await db
        .select({
          id: orderItems.id,
          orderId: orderItems.orderId,
          name: orderItems.productName,
          picture: orderItems.pictureUrl,
          quantity: orderItems.quantity,
          localCustomizationTest: sql<number>`COALESCE(JSON_CONTAINS_PATH(${orderItems.customization}, 'one', '$.production.localTest'), 0)`,
        })
        .from(orderItems)
        .where(
          inArray(
            orderItems.orderId,
            rows.map((row) => row.id),
          ),
        )
    : [];
  // MySQL may include the large underlying customization JSON in its filesort
  // even though only JSON_CONTAINS_PATH is projected. Sort the small result set
  // for this bounded page in memory to avoid exhausting the server sort buffer.
  items.sort((a, b) => a.id - b.id);
  const counts = await db
    .select({ status: orders.status, total: count() })
    .from(orders)
    .where(search.customer ? eq(orders.userId, search.customer) : undefined)
    .groupBy(orders.status);
  const grouped = Object.groupBy(items, (item) => item.orderId);
  const selected =
    search.customer && reader.canReadCustomers
      ? (
          await db
            .select({ id: users.id, name: users.name, phone: users.phone })
            .from(users)
            .where(eq(users.id, search.customer))
            .limit(1)
        )[0]
      : undefined;
  return {
    total,
    simulationAllowed: localPaymentSimulationEnabled(),
    operations: {
      canPack: reader.canFulfillOrders,
      canShip: reader.canShipOrders,
      canClose: reader.canCloseOrders,
    },
    canAccessReturns: reader.canReviewReturns || reader.canReceiveReturns,
    canSearchCustomers: reader.canReadCustomers === true,
    selectedCustomer: selected
      ? {
          id: selected.id,
          name: selected.name || "未设置昵称",
          phone: selected.phone && selected.phone.length >= 7 ? maskPhone(selected.phone) : "—",
        }
      : undefined,
    current,
    pageSize: orderPageSize,
    counts,
    rows: rows.map((row) => ({
      ...row,
      items: grouped[row.id] ?? [],
      localCustomizationTest: (grouped[row.id] ?? []).some(
        (item) => Number(item.localCustomizationTest) > 0,
      ),
    })),
  };
}

export async function readAdminOrder(id: number) {
  const reader = await requireCatalogReader("/admin/orders/" + id);
  if (!reader.canReadOrders) forbidden();
  const db = getDatabase();
  await assertLineSchema(db, "order_items");
  const [row] = await db
    .select({
      id: orders.id,
      number: orders.orderNumber,
      userId: orders.userId,
      userName: users.name,
      quantity: orders.productsCount,
      amount: orders.payableAmount,
      productsAmount: orders.productsAmount,
      shippingFee: orders.shippingFee,
      discountAmount: orders.discountAmount,
      status: orders.status,
      paymentMethod: orders.paymentMethod,
      paymentTime: orders.paymentTime,
      simulatedPayment: sql<boolean>`COALESCE(${orders.paymentOrderNumber} LIKE 'SIMULATED-%', FALSE)`,
      createdAt: orders.createdAt,
      expressCompany: orders.expressCompany,
      expressNumber: orders.expressNumber,
      recipientName: orders.recipientName,
      recipientPhone: orders.recipientPhone,
      recipientAddress: orders.recipientAddress,
    })
    .from(orders)
    .leftJoin(users, eq(users.id, orders.userId))
    .where(eq(orders.id, id))
    .limit(1);
  if (!row) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
  // Large native customization JSON does not fit MySQL’s common filesort
  // buffer; this query is still scoped to the one authorized order.
  items.sort((a, b) => a.id - b.id);
  const [events] = await db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).limit(1);
  const audit = await db
    .select()
    .from(orderFulfillmentEvents)
    .where(eq(orderFulfillmentEvents.orderId, id))
    .orderBy(desc(orderFulfillmentEvents.id));
  const entitledPayment = reader.canReviewReturns;
  let paymentLedger: {
    state: string;
    provider: string;
    merchantTradeNo: string;
    providerTransactionId: string | null;
    amount: string;
    currency: string;
    paidAt: Date | null;
    refundState: string | null;
    refundReference: string | null;
  } | null = null;
  if (entitledPayment && (await paymentSchemaPresent(db))) {
    const [attempt] = await db
      .select({
        state: paymentAttempts.state,
        provider: paymentAttempts.provider,
        merchantTradeNo: paymentAttempts.merchantTradeNo,
        providerTransactionId: paymentAttempts.providerTransactionId,
        amountMinor: paymentAttempts.amountMinor,
        currency: paymentAttempts.currency,
        paidAt: paymentAttempts.paidAt,
      })
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, id))
      .orderBy(desc(paymentAttempts.id))
      .limit(1);
    const [refund] = await db
      .select({ state: paymentRefunds.state, reference: paymentRefunds.merchantRefundNo })
      .from(paymentRefunds)
      .where(eq(paymentRefunds.orderId, id))
      .limit(1);
    if (attempt)
      paymentLedger = {
        ...attempt,
        amount: fromMinor(attempt.amountMinor),
        refundState: refund?.state ?? null,
        refundReference: refund?.reference ?? null,
      };
  }
  const { recipientName, recipientPhone, recipientAddress, ...detail } = row;
  return {
    ...detail,
    simulationAllowed: localPaymentSimulationEnabled(),
    entitledPayment,
    paymentLedger,
    ...orderRecipient({ recipientName, recipientPhone, recipientAddress }, reader),
    operations: {
      canPack: reader.canFulfillOrders,
      canShip: reader.canShipOrders,
      canClose: reader.canCloseOrders,
    },
    canAccessReturns: reader.canReviewReturns || reader.canReceiveReturns,
    canReviewReturns: reader.canReviewReturns,
    audit,
    localCustomizationTest: items.some((item) => hasNativeLocalTest(item.customization)),
    items,
    events,
  };
}
