import { getDatabase } from "@/infrastructure/database";
import { orderItems, orders, productCategories, products, productSkus, users } from "@/lib/schema";
import { and, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { OrderStatus, OrderStatusMap } from "@/enums/order";

export async function readOverview() {
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) forbidden();
  const db = getDatabase();
  const inventory = db
    .select({
      id: products.id,
      enabled: products.enabled,
      variants: sql<number>`count(${productSkus.id})`.as("variants"),
      stock: sql<number>`coalesce(sum(${productSkus.stocks}), 0)`.as("stock"),
      availablePrice: sql<
        string | null
      >`min(case when ${productSkus.stocks} > 0 then ${productSkus.price} else null end)`.as(
        "available_price",
      ),
    })
    .from(products)
    .leftJoin(productSkus, eq(products.id, productSkus.productId))
    .groupBy(products.id, products.enabled)
    .as("inventory");
  const [row] = await db
    .select({
      total: sql<number>`count(*)`,
      noSku: sql<number>`coalesce(sum(case when ${inventory.variants} = 0 then 1 else 0 end), 0)`,
      oneSku: sql<number>`coalesce(sum(case when ${inventory.variants} = 1 then 1 else 0 end), 0)`,
      someSkus: sql<number>`coalesce(sum(case when ${inventory.variants} between 2 and 4 then 1 else 0 end), 0)`,
      manySkus: sql<number>`coalesce(sum(case when ${inventory.variants} >= 5 then 1 else 0 end), 0)`,
      lowerPrice: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.availablePrice} < 100 then 1 else 0 end), 0)`,
      midPrice: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.availablePrice} >= 100 and ${inventory.availablePrice} < 500 then 1 else 0 end), 0)`,
      upperPrice: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.availablePrice} >= 500 and ${inventory.availablePrice} < 2000 then 1 else 0 end), 0)`,
      premiumPrice: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.availablePrice} >= 2000 then 1 else 0 end), 0)`,
      published: sql<number>`coalesce(sum(case when ${inventory.enabled} then 1 else 0 end), 0)`,
      missing: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.variants} = 0 then 1 else 0 end), 0)`,
      outOfStock: sql<number>`coalesce(sum(case when ${inventory.enabled} and ${inventory.variants} > 0 and ${inventory.stock} = 0 then 1 else 0 end), 0)`,
    })
    .from(inventory);
  const categories = await db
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
    .limit(8);
  const skuRanking = await db
    .select({
      id: products.id,
      name: products.name,
      quantity: sql<number>`count(${productSkus.id})`,
    })
    .from(products)
    .innerJoin(productSkus, eq(productSkus.productId, products.id))
    .groupBy(products.id, products.name)
    .orderBy(desc(sql`count(${productSkus.id})`), products.id)
    .limit(5);
  return {
    skuRanking: skuRanking.map((row) => ({ ...row, quantity: Number(row.quantity) })),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name ?? "未归类",
      total: Number(category.total),
      published: Number(category.published),
    })),
    skuBands: [row.noSku, row.oneSku, row.someSkus, row.manySkus].map(Number),
    priceBands: [row.lowerPrice, row.midPrice, row.upperPrice, row.premiumPrice].map(Number),
    total: Number(row.total),
    published: Number(row.published),
    missing: Number(row.missing),
    outOfStock: Number(row.outOfStock),
    canPublish: reader.canPublish === true,
  };
}

export type SalesPeriod = "day" | "month" | "year";
export async function readOrderOverview(period: SalesPeriod = "day") {
  const reader = await requireCatalogReader(
    period === "day" ? "/admin" : "/admin?view=orders&period=" + period,
  );
  if (!reader.canReadOverview) forbidden();
  const db = getDatabase();
  const [orderSummary, orderRows, dayRows] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)`,
        paidAmount: sql<string>`coalesce(sum(case when ${orders.paymentTime} is not null and ${orders.status} <> ${OrderStatus.CANCELED} and ${orders.status} <> ${OrderStatus.REFUNDED} then ${orders.payableAmount} else 0 end), 0)`,
        paidCount: sql<number>`coalesce(sum(case when ${orders.paymentTime} is not null and ${orders.status} <> ${OrderStatus.CANCELED} and ${orders.status} <> ${OrderStatus.REFUNDED} then 1 else 0 end), 0)`,
        averagePaid: sql<string>`coalesce(round(avg(case when ${orders.paymentTime} is not null and ${orders.status} <> ${OrderStatus.CANCELED} and ${orders.status} <> ${OrderStatus.REFUNDED} then ${orders.payableAmount} else null end), 2), 0)`,
        todayKey: sql<string>`date_format(current_date, '%Y-%m-%d')`,
        nowHour: sql<number>`hour(now())`,
      })
      .from(orders),
    db
      .select({ status: orders.status, count: sql<number>`count(*)` })
      .from(orders)
      .groupBy(orders.status),
    db
      .select({
        date: sql<string>`date_format(${orders.createdAt}, '%Y-%m-%d')`,
        count: sql<number>`count(*)`,
      })
      .from(orders)
      .where(
        sql`${orders.createdAt} >= current_date - interval 6 day and ${orders.createdAt} < current_date + interval 1 day`,
      )
      .groupBy(sql`date_format(${orders.createdAt}, '%Y-%m-%d')`),
  ]);
  const byStatus = new Map(orderRows.map((r) => [r.status, Number(r.count)]));
  const byDay = new Map(dayRows.map((r) => [r.date, Number(r.count)]));
  const today = new Date(orderSummary[0].todayKey + "T00:00:00Z");
  const orderTrend = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setUTCDate(today.getUTCDate() - (6 - index));
    const key = day.toISOString().slice(0, 10);
    return { date: key, count: byDay.get(key) ?? 0 };
  });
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
  const todayCondition = sql`${orders.paymentTime} >= current_date and ${orders.paymentTime} <= now()`;
  const priorCondition = sql`${orders.paymentTime} >= date_sub(${start},interval 1 year) and ${orders.paymentTime} <= date_sub(now(),interval 1 year)`;
  const [salesSummary] = await db
    .select({
      todayAmount: sql<string>`coalesce(sum(case when ${todayCondition} then ${orders.payableAmount} else 0 end),0)`,
      todayCount: sql<number>`coalesce(sum(case when ${todayCondition} then 1 else 0 end),0)`,
      todayUnits: sql<number>`coalesce(sum(case when ${todayCondition} then ${orders.productsCount} else 0 end),0)`,
      periodAmount: sql<string>`coalesce(sum(case when ${inPeriod} then ${orders.payableAmount} else 0 end),0)`,
      periodCount: sql<number>`coalesce(sum(case when ${inPeriod} then 1 else 0 end),0)`,
      periodUnits: sql<number>`coalesce(sum(case when ${inPeriod} then ${orders.productsCount} else 0 end),0)`,
      previousAmount: sql<string>`coalesce(sum(case when ${priorCondition} then ${orders.payableAmount} else 0 end),0)`,
      previousCount: sql<number>`coalesce(sum(case when ${priorCondition} then 1 else 0 end),0)`,
      previousUnits: sql<number>`coalesce(sum(case when ${priorCondition} then ${orders.productsCount} else 0 end),0)`,
    })
    .from(orders)
    .where(paid);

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
  const [periodBuckets, previousBuckets] = await Promise.all([
    bucketQuery(inPeriod),
    bucketQuery(priorCondition),
  ]);
  const currMap = new Map(periodBuckets.map((row) => [Number(row.bucket), row]));
  const prevMap = new Map(previousBuckets.map((row) => [Number(row.bucket), row]));
  const bucketCount =
    period === "day"
      ? Number(orderSummary[0].nowHour) + 1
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
  const buyerCounts = db
    .select({
      id: orders.userId,
      orders: sql<number>`count(*)`.as("paid_orders"),
    })
    .from(orders)
    .where(paid)
    .groupBy(orders.userId)
    .as("buyer_counts");
  const [customerRows, productRows, buyerSummary] = await Promise.all([
    db
      .select({
        id: orders.userId,
        name: users.name,
        quantity: sql<number>`sum(${orders.productsCount})`,
        orders: sql<number>`count(*)`,
        amount: sql<string>`sum(${orders.payableAmount})`,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(and(paid, inPeriod))
      .groupBy(orders.userId, users.name)
      .orderBy(desc(sql`sum(${orders.productsCount})`), orders.userId)
      .limit(5),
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
      .select({
        buyers: sql<number>`count(*)`,
        repeatBuyers: sql<number>`coalesce(sum(case when ${buyerCounts.orders} > 1 then 1 else 0 end),0)`,
      })
      .from(buyerCounts),
  ]);
  return {
    period,
    salesTrend,
    today: {
      amount: String(salesSummary.todayAmount),
      orders: Number(salesSummary.todayCount),
      units: Number(salesSummary.todayUnits),
    },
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
    total: Number(orderSummary[0].total),
    paidAmount: String(orderSummary[0].paidAmount),
    paidCount: Number(orderSummary[0].paidCount),
    averagePaid: String(orderSummary[0].averagePaid),
    status: Object.values(OrderStatus).map((status) => ({
      status,
      label: OrderStatusMap[status],
      count: byStatus.get(status) ?? 0,
    })),
    trend: orderTrend,
    customers: customerRows.map((r) => ({
      id: r.id,
      name: r.name ?? "用户 " + r.id,
      quantity: Number(r.quantity),
      orders: Number(r.orders),
      amount: String(r.amount),
    })),
    bestSellers: productRows.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: Number(r.quantity),
      amount: String(r.amount),
    })),
    buyers: Number(buyerSummary[0].buyers),
    repeatBuyers: Number(buyerSummary[0].repeatBuyers),
  };
}
