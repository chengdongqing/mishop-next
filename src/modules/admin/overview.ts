import { reportScope, shopTime } from "./overview-window";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, afterSaleRequests, orders, users } from "@/lib/schema";
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { OrderStatus } from "@/enums/order";

export { readOverview, readProductSales } from "./product-overview";
export { overviewQueueStatuses } from "./overview-contract";
import { overviewQueueStatuses } from "./overview-contract";
export type { SalesPeriod } from "./overview-contract";
import { overviewSeries, rangeBuckets, type SalesPeriod } from "./overview-contract";
import { readOverviewWindow, yearAgoScope, alignHistory } from "./overview-window";
async function orderQueueRows(db: ReturnType<typeof getDatabase>) {
  const rows = await db
    .select({ status: orders.status, count: sql<number>`count(*)` })
    .from(orders)
    .where(inArray(orders.status, [...overviewQueueStatuses]))
    .groupBy(orders.status);
  const counts = new Map(rows.map((row) => [row.status, Number(row.count)]));
  const [afterSales] = await db
    .select({ count: sql<number>`count(*)` })
    .from(afterSaleRequests)
    .where(inArray(afterSaleRequests.state, ["requested", "return_sent", "refund_pending"]));
  return [
    ...overviewQueueStatuses.map((status) => ({ status, count: counts.get(status) ?? 0 })),
    { status: "afterSales" as const, count: Number(afterSales.count) },
  ];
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
  const inPeriod = reportScope(orders.paymentTime, start, end);
  const priorCondition = yearAgoScope(orders.paymentTime, start, end);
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
        ? sql`date_add(${shopTime(orders.paymentTime)},interval 1 year)`
        : shopTime(orders.paymentTime);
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
  const placed = reportScope(orders.createdAt, start, end);
  const [[salesSummary], status, periodBuckets, previousBuckets, periodStatuses, hourRows] =
    await Promise.all([
      summaryQuery,
      includeQueue ? orderQueueRows(db) : Promise.resolve([]),
      bucketQuery(inPeriod),
      bucketQuery(priorCondition, true),
      db
        .select({ status: orders.status, count: sql<number>`count(*)` })
        .from(orders)
        .where(placed)
        .groupBy(orders.status),
      db
        .select({
          hour: sql<number>`hour(${shopTime(orders.createdAt)})`,
          orders: sql<number>`count(*)`,
          people: sql<number>`count(distinct ${orders.userId})`,
        })
        .from(orders)
        .where(placed)
        .groupBy(sql`hour(${shopTime(orders.createdAt)})`),
    ]);
  const hours = new Map(hourRows.map((row) => [Number(row.hour), row]));
  const distribution = Array.from({ length: 24 }, (_, h) => {
    const future = start === today && h > hour;
    const row = hours.get(h);
    return {
      label: String(h).padStart(2, "0") + ":00",
      orders: future ? null : Number(row?.orders ?? 0),
      people: future ? null : Number(row?.people ?? 0),
    };
  });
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
              ? start.slice(0, 7) + "-" + String(key).padStart(2, "0")
              : start.slice(0, 4) + "-" + String(key).padStart(2, "0"),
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
    distribution,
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
  };
}

async function customerReader() {
  const reader = await requireCatalogReader("/admin?view=users");
  if (!reader.canReadOverview || !reader.canReadCustomers) forbidden();
  return reader;
}
export async function readAccountSnapshot() {
  const reader = await customerReader();
  const [row] = await getDatabase()
    .select({
      registered: sql<number>`count(*)`,
      enabled: sql<number>`count(case when ${users.enabled} then 1 end)`,
      admins: reader.canManageAdministrators
        ? sql<number>`count(${adminReaders.userId})`
        : sql<null>`null`,
    })
    .from(users)
    .leftJoin(adminReaders, eq(users.id, adminReaders.userId));
  return {
    registered: Number(row.registered),
    admins: row.admins === null ? null : Number(row.admins),
    enabled: Number(row.enabled),
    disabled: Number(row.registered) - Number(row.enabled),
  };
}

export async function readUserOverview(
  period: SalesPeriod = "day",
  date?: string,
  endDate?: string,
) {
  await customerReader();
  const db = getDatabase();
  const window = await readOverviewWindow(period, date, endDate);
  const { start, end, selection } = window;
  const buckets = overviewSeries(window);
  const customer = isNull(adminReaders.userId);
  const joins = eq(users.id, adminReaders.userId);
  const paid = and(
    customer,
    isNotNull(orders.paymentTime),
    ne(orders.status, OrderStatus.CANCELED),
    ne(orders.status, OrderStatus.REFUNDED),
    reportScope(orders.paymentTime, start, end),
  );
  const byBuyer = db
    .select({
      id: users.id,
      name: users.name,
      amount: sql<string>`sum(${orders.payableAmount})`.as("spent"),
      units: sql<number>`sum(${orders.productsCount})`.as("units"),
      orders: sql<number>`count(*)`.as("purchases"),
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .leftJoin(adminReaders, joins)
    .where(paid)
    .groupBy(users.id, users.name)
    .as("buyers");
  const ranking = (by: "amount" | "units") =>
    db.select().from(byBuyer).orderBy(desc(byBuyer[by]), byBuyer.id).limit(5);
  const registrations = (scope: ReturnType<typeof sql>) =>
    db
      .select({
        key: sql<string>`date_format(${shopTime(users.createdAt)},${buckets.pattern})`.as(
          "joined_bucket",
        ),
        count: sql<number>`count(*)`,
      })
      .from(users)
      .leftJoin(adminReaders, joins)
      .where(and(customer, scope))
      .groupBy(sql`joined_bucket`);
  const [growth, history, [paidStats], amountRank, quantityRank] = await Promise.all([
    registrations(reportScope(users.createdAt, start, end)),
    registrations(yearAgoScope(users.createdAt, start, end)),
    db
      .select({
        buyers: sql<number>`count(*)`,
        repeat: sql<number>`count(case when ${byBuyer.orders}>=2 then 1 end)`,
        amount: sql<string>`coalesce(sum(${byBuyer.amount}),0)`,
      })
      .from(byBuyer),
    ranking("amount"),
    ranking("units"),
  ]);
  const counts = new Map(growth.map((r) => [r.key, Number(r.count)]));
  const trend = buckets.keys.map((key) => ({ key, value: counts.get(key) ?? 0 }));
  const rows = (items: typeof amountRank) =>
    items.map((row) => ({
      ...row,
      amount: String(row.amount),
      units: Number(row.units),
      orders: Number(row.orders),
    }));
  return {
    selection,
    trend,
    comparison: alignHistory(buckets.keys, history, (row) => row.key, { key: "", count: 0 })?.map(
      (row) => (row ? Number(row.count) : null),
    ),
    newUsers: trend.reduce((sum, row) => sum + row.value, 0),
    buyers: Number(paidStats.buyers),
    repeat: Number(paidStats.repeat),
    amount: String(paidStats.amount),
    amountRank: rows(amountRank),
    quantityRank: rows(quantityRank),
  };
}
