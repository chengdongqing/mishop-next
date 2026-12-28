import { catalogAvailability } from "./catalog-availability";
import { getDatabase } from "@/infrastructure/database";
import { orderItems, orders, productCategories, products, productSkus, users } from "@/lib/schema";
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
  const predicates = catalogAvailability(inventory.enabled, inventory.variants, inventory.stock);
  const [[row], categories, issues] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)`,
        published: sql<number>`coalesce(sum(case when ${predicates.published} then 1 else 0 end),0)`,
        missing: sql<number>`coalesce(sum(case when ${predicates.missing} then 1 else 0 end),0)`,
        outOfStock: sql<number>`coalesce(sum(case when ${predicates["out-of-stock"]} then 1 else 0 end),0)`,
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
      .where(or(predicates.missing, predicates["out-of-stock"]))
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

export { overviewQueueStatuses } from "./overview-contract";
import { overviewQueueStatuses } from "./overview-contract";
export type { SalesPeriod } from "./overview-contract";
import { rangeBuckets, type SalesPeriod } from "./overview-contract";
import { readOverviewWindow } from "./overview-window";
async function orderQueueRows(db: ReturnType<typeof getDatabase>) {
  const rows = await db
    .select({ status: orders.status, count: sql<number>`count(*)` })
    .from(orders)
    .where(inArray(orders.status, [...overviewQueueStatuses]))
    .groupBy(orders.status);
  const counts = new Map(rows.map((row) => [row.status, Number(row.count)]));
  return overviewQueueStatuses.map((status) => ({ status, count: counts.get(status) ?? 0 }));
}
export async function readOrderQueue() {
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) forbidden();
  return orderQueueRows(getDatabase());
}
export async function readOrderOverview(
  period: SalesPeriod = "day",
  includeQueue = true,
  date?: string,
  endDate?: string,
) {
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
  const { start, end, today, hour, selection } = await readOverviewWindow(period, date, endDate);
  const inPeriod = sql`${orders.paymentTime} >= ${start} and ${orders.paymentTime} < ${end} and ${orders.paymentTime} <= now()`;
  const priorCondition = sql`${orders.paymentTime} >= date_sub(${start},interval 1 year) and ${orders.paymentTime} < date_sub(${end},interval 1 year) and ${orders.paymentTime} <= date_sub(now(),interval 1 year)`;
  const summaryQuery = db
    .select({
      periodAmount: sql<string>`coalesce(sum(case when ${inPeriod} then ${orders.payableAmount} else 0 end),0)`,
      periodCount: sql<number>`coalesce(sum(case when ${inPeriod} then 1 else 0 end),0)`,
      periodUnits: sql<number>`coalesce(sum(case when ${inPeriod} then ${orders.productsCount} else 0 end),0)`,
      previousAmount: sql<string>`coalesce(sum(case when ${priorCondition} then ${orders.payableAmount} else 0 end),0)`,
      previousCount: sql<number>`coalesce(sum(case when ${priorCondition} then 1 else 0 end),0)`,
      previousUnits: sql<number>`coalesce(sum(case when ${priorCondition} then ${orders.productsCount} else 0 end),0)`,
    })
    .from(orders)
    .where(and(paid, or(inPeriod, priorCondition)));

  const range = period === "range" ? rangeBuckets(selection, today) : null;
  const bucketPattern =
    range?.pattern ?? (period === "day" ? "%H" : period === "month" ? "%d" : "%m");
  const bucketQuery = (condition: ReturnType<typeof sql>, prior = false) => {
    const time =
      prior && range
        ? sql`date_add(${orders.paymentTime},interval 1 year)`
        : sql`${orders.paymentTime}`;
    const bucket = range
      ? sql<string>`date_format(${time},${bucketPattern})`
      : sql<number>`cast(date_format(${time},${bucketPattern}) as unsigned)`;
    return db
      .select({
        bucket,
        amount: sql<string>`sum(${orders.payableAmount})`,
        orders: sql<number>`count(*)`,
        units: sql<number>`sum(${orders.productsCount})`,
      })
      .from(orders)
      .where(and(paid, condition))
      .groupBy(sql`1`);
  };
  const [[salesSummary], status, periodBuckets, previousBuckets, productRows, periodStatuses] =
    await Promise.all([
      summaryQuery,
      includeQueue ? orderQueueRows(db) : Promise.resolve([]),
      bucketQuery(inPeriod),
      bucketQuery(priorCondition, true),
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
      db
        .select({ status: orders.status, count: sql<number>`count(*)` })
        .from(orders)
        .where(
          sql`${orders.createdAt} >= ${start} and ${orders.createdAt} < ${end} and ${orders.createdAt} <= now()`,
        )
        .groupBy(orders.status),
    ]);
  const todayDate = new Date(today + "T00:00:00Z");
  const selectedEnd = new Date(end + "T00:00:00Z");
  selectedEnd.setUTCDate(selectedEnd.getUTCDate() - 1);
  const current = end > today;
  const currMap = new Map(periodBuckets.map((row) => [String(row.bucket), row]));
  const prevMap = new Map(previousBuckets.map((row) => [String(row.bucket), row]));
  const bucketCount =
    period === "day"
      ? current
        ? hour + 1
        : 24
      : period === "month"
        ? current
          ? todayDate.getUTCDate()
          : selectedEnd.getUTCDate()
        : current
          ? todayDate.getUTCMonth() + 1
          : 12;
  const keys =
    range?.keys ?? Array.from({ length: bucketCount }, (_, i) => (period === "day" ? i : i + 1));
  const salesTrend = keys.map((key) => {
    const current = currMap.get(String(key)),
      previous = prevMap.get(String(key));
    return {
      key,
      label:
        period === "range"
          ? String(key)
          : period === "day"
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
    selection,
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
    status,
    periodStatuses: periodStatuses.map((row) => ({ status: row.status, count: Number(row.count) })),
    bestSellers: productRows.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: Number(r.quantity),
      amount: String(r.amount),
    })),
  };
}

/** Current registered accounts and lifetime paid orders for those accounts;
 * a customer-reading grant is required before exposing named rankings. */
export async function readUserOverview(
  period: SalesPeriod = "day",
  date?: string,
  endDate?: string,
) {
  const reader = await requireCatalogReader("/admin?view=users");
  if (!reader.canReadOverview || !reader.canReadCustomers) forbidden();
  const db = getDatabase();
  const { start, end, selection } = await readOverviewWindow(period, date, endDate);
  const paidRange = sql`${orders.paymentTime} >= ${start} and ${orders.paymentTime} < ${end} and ${orders.paymentTime} <= now()`;
  const paid = and(
    isNotNull(orders.paymentTime),
    ne(orders.status, OrderStatus.CANCELED),
    ne(orders.status, OrderStatus.REFUNDED),
  );
  const totals = db
    .select({
      registered: sql<number>`count(*)`,
      newUsers: sql<number>`coalesce(sum(case when ${users.createdAt} >= ${start} and ${users.createdAt} < ${end} and ${users.createdAt} <= now() then 1 else 0 end),0)`,
      newToday: sql<number>`coalesce(sum(case when ${users.createdAt} >= current_date and ${users.createdAt} <= now() then 1 else 0 end),0)`,
      newMonth: sql<number>`coalesce(sum(case when ${users.createdAt} >= date_format(current_date,'%Y-%m-01') and ${users.createdAt} <= now() then 1 else 0 end),0)`,
    })
    .from(users);
  const buyers = db
    .select({
      buyers: sql<number>`count(distinct ${orders.userId})`,
      amount: sql<string>`coalesce(sum(${orders.payableAmount}),0)`,
      orders: sql<number>`count(*)`,
      units: sql<number>`coalesce(sum(${orders.productsCount}),0)`,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .where(and(paid, paidRange));
  const ranking = (by: "amount" | "units") =>
    db
      .select({
        id: users.id,
        name: users.name,
        amount: sql<string>`sum(${orders.payableAmount})`,
        units: sql<number>`sum(${orders.productsCount})`,
        orders: sql<number>`count(*)`,
      })
      .from(orders)
      .innerJoin(users, eq(orders.userId, users.id))
      .where(and(paid, paidRange))
      .groupBy(users.id, users.name)
      .orderBy(
        desc(
          by === "amount" ? sql`sum(${orders.payableAmount})` : sql`sum(${orders.productsCount})`,
        ),
        users.id,
      )
      .limit(5);
  const [[registered], [transactions], amountRank, quantityRank, genderRows] = await Promise.all([
    totals,
    buyers,
    ranking("amount"),
    ranking("units"),
    db
      .select({ gender: users.gender, count: sql<number>`count(*)` })
      .from(users)
      .where(
        sql`${users.createdAt} >= ${start} and ${users.createdAt} < ${end} and ${users.createdAt} <= now()`,
      )
      .groupBy(users.gender),
  ]);
  const rows = (values: typeof amountRank) =>
    values.map((row) => ({
      id: row.id,
      name: row.name,
      amount: String(row.amount),
      units: Number(row.units),
      orders: Number(row.orders),
    }));
  return {
    selection,
    registered: Number(registered.registered),
    newUsers: Number(registered.newUsers),
    newToday: Number(registered.newToday),
    newMonth: Number(registered.newMonth),
    buyers: Number(transactions.buyers),
    amount: String(transactions.amount),
    orders: Number(transactions.orders),
    units: Number(transactions.units),
    amountRank: rows(amountRank),
    quantityRank: rows(quantityRank),
    genders: genderRows.map((row) => ({ gender: row.gender, count: Number(row.count) })),
  };
}
