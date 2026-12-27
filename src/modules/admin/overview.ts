import { getDatabase } from "@/infrastructure/database";
import { orderItems, orders, productCategories, products, productSkus } from "@/lib/schema";
import { and, desc, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { OrderStatus } from "@/enums/order";

export async function readOverview() {
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) forbidden();
  const db = getDatabase();
  const inventory = db
    .select({
      id: products.id,
      name: products.name,
      enabled: products.enabled,
      variants: sql<number>`count(${productSkus.id})`.as("variants"),
      stock: sql<number>`coalesce(sum(${productSkus.stocks}), 0)`.as("stock"),
    })
    .from(products)
    .leftJoin(productSkus, eq(productSkus.productId, products.id))
    .groupBy(products.id, products.name, products.enabled)
    .as("inventory");
  const [[row], categories, issues] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)`,
        published: sql<number>`coalesce(sum(case when ${inventory.enabled} then 1 else 0 end),0)`,
        missing: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.variants} = 0 then 1 else 0 end),0)`,
        outOfStock: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.variants} > 0 and ${inventory.stock} <= 0 then 1 else 0 end),0)`,
      })
      .from(inventory),
    db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        total: sql<number>`count(*)`,
        published: sql<number>`sum(case when ${products.enabled} then 1 else 0 end)`,
      })
      .from(products)
      .leftJoin(productCategories, eq(products.categoryId, productCategories.id))
      .groupBy(productCategories.id, productCategories.name)
      .orderBy(desc(sql`count(*)`), productCategories.id)
      .limit(8),
    db
      .select({ id: inventory.id, name: inventory.name, variants: inventory.variants })
      .from(inventory)
      .where(
        and(
          eq(inventory.enabled, true),
          sql`(${inventory.variants} = 0 or ${inventory.stock} <= 0)`,
        ),
      )
      .orderBy(sql`case when ${inventory.variants} = 0 then 0 else 1 end`, desc(inventory.id))
      .limit(6),
  ]);
  return {
    total: Number(row.total),
    published: Number(row.published),
    missing: Number(row.missing),
    outOfStock: Number(row.outOfStock),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      total: Number(category.total),
      published: Number(category.published),
    })),
    issues: issues.map((issue) => ({
      id: issue.id,
      name: issue.name,
      missing: Number(issue.variants) === 0,
    })),
  };
}

export const overviewQueueStatuses = [
  OrderStatus.PENDING_PAYMENT,
  OrderStatus.PENDING_PACKING,
  OrderStatus.PENDING_SHIPPING,
  OrderStatus.PENDING_DELIVERY,
] as const;

export type SalesPeriod = "day" | "month" | "year";
export async function readOrderOverview(period: SalesPeriod = "day") {
  const reader = await requireCatalogReader(
    period === "day" ? "/admin" : "/admin?view=orders&period=" + period,
  );
  if (!reader.canReadOverview) forbidden();
  const db = getDatabase();
  const paid = and(
    isNotNull(orders.paymentTime),
    ne(orders.status, OrderStatus.CANCELED),
    ne(orders.status, OrderStatus.REFUNDED),
  );
  const start =
    period === "month"
      ? sql`date_format(current_date,'%Y-%m-01')`
      : period === "year"
        ? sql`date_format(current_date,'%Y-01-01')`
        : sql`current_date`;
  const inPeriod = sql`${orders.paymentTime} >= ${start} and ${orders.paymentTime} <= now()`;
  const priorCondition = sql`${orders.paymentTime} >= date_sub(${start},interval 1 year) and ${orders.paymentTime} <= date_sub(now(),interval 1 year)`;
  const summaryQuery = db
    .select({
      todayKey: sql<string>`date_format(current_date,'%Y-%m-%d')`,
      nowHour: sql<number>`hour(now())`,
      periodAmount: sql<string>`coalesce(sum(case when ${inPeriod} then ${orders.payableAmount} else 0 end),0)`,
      periodCount: sql<number>`coalesce(sum(case when ${inPeriod} then 1 else 0 end),0)`,
      periodUnits: sql<number>`coalesce(sum(case when ${inPeriod} then ${orders.productsCount} else 0 end),0)`,
      previousAmount: sql<string>`coalesce(sum(case when ${priorCondition} then ${orders.payableAmount} else 0 end),0)`,
      previousCount: sql<number>`coalesce(sum(case when ${priorCondition} then 1 else 0 end),0)`,
      previousUnits: sql<number>`coalesce(sum(case when ${priorCondition} then ${orders.productsCount} else 0 end),0)`,
    })
    .from(orders)
    .where(and(paid, or(inPeriod, priorCondition)));

  const bucketPattern = period === "day" ? "%H" : period === "month" ? "%d" : "%m";
  const bucket = sql<number>`cast(date_format(${orders.paymentTime},${bucketPattern}) as unsigned)`;
  const bucketQuery = (range: ReturnType<typeof sql>) =>
    db
      .select({
        bucket,
        amount: sql<string>`sum(${orders.payableAmount})`,
        orders: sql<number>`count(*)`,
        units: sql<number>`sum(${orders.productsCount})`,
      })
      .from(orders)
      .where(and(paid, range))
      .groupBy(sql`1`);
  const [[salesSummary], orderRows, periodBuckets, previousBuckets, productRows] =
    await Promise.all([
      summaryQuery,
      db
        .select({ status: orders.status, count: sql<number>`count(*)` })
        .from(orders)
        .where(inArray(orders.status, [...overviewQueueStatuses]))
        .groupBy(orders.status),
      bucketQuery(inPeriod),
      bucketQuery(priorCondition),
      db
        .select({
          id: orderItems.productId,
          name: sql<string>`max(${orderItems.productName})`,
          quantity: sql<number>`sum(${orderItems.quantity})`,
          amount: sql<string>`sum(${orderItems.subtotal})`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(paid, inPeriod))
        .groupBy(orderItems.productId)
        .orderBy(desc(sql`sum(${orderItems.quantity})`), orderItems.productId)
        .limit(5),
    ]);
  const byStatus = new Map(orderRows.map((row) => [row.status, Number(row.count)]));
  const today = new Date(salesSummary.todayKey + "T00:00:00Z");
  const currMap = new Map(periodBuckets.map((row) => [Number(row.bucket), row]));
  const prevMap = new Map(previousBuckets.map((row) => [Number(row.bucket), row]));
  const bucketCount =
    period === "day"
      ? Number(salesSummary.nowHour) + 1
      : period === "month"
        ? today.getUTCDate()
        : today.getUTCMonth() + 1;
  const salesTrend = Array.from({ length: bucketCount }, (_, i) => {
    const key = period === "day" ? i : i + 1;
    const current = currMap.get(key),
      previous = prevMap.get(key);
    return {
      key,
      label:
        period === "day"
          ? String(key).padStart(2, "0") + ":00"
          : period === "month"
            ? key + "日"
            : key + "月",
      amount: String(current?.amount ?? "0.00"),
      orders: Number(current?.orders ?? 0),
      units: Number(current?.units ?? 0),
      previousAmount: String(previous?.amount ?? "0.00"),
    };
  });
  return {
    period,
    salesTrend,
    current: {
      amount: String(salesSummary.periodAmount),
      orders: Number(salesSummary.periodCount),
      units: Number(salesSummary.periodUnits),
    },
    previous: {
      amount: String(salesSummary.previousAmount),
      orders: Number(salesSummary.previousCount),
      units: Number(salesSummary.previousUnits),
    },
    status: overviewQueueStatuses.map((status) => ({ status, count: byStatus.get(status) ?? 0 })),
    bestSellers: productRows.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: Number(r.quantity),
      amount: String(r.amount),
    })),
  };
}
