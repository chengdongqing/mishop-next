import { reportScope, shopTime } from "./overview-window";
import { BEHAVIOR_RETENTION_DAYS } from "@/modules/analytics/policy";
import { customerBehaviorEvents as events } from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { orderItems, orders, productCategories, products, productSkus } from "@/lib/schema";
import { and, inArray, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { OrderStatus } from "@/enums/order";
import { catalogAvailability } from "./catalog-availability";
import { readOverviewWindow, yearAgoScope, alignHistory } from "./overview-window";
import { overviewSeries, reportSelection, type OverviewSelection } from "./overview-contract";

const lowThreshold = 5;
async function overviewDb() {
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) forbidden();
  return getDatabase();
}

export async function readOverview() {
  const db = await overviewDb();
  const inv = db
    .select({
      id: products.id,
      name: products.name,
      categoryId: products.categoryId,
      enabled: products.enabled,
      variants: sql<number>`count(${productSkus.id})`.as("variants"),
      stock: sql<number>`coalesce(sum(${productSkus.stocks}),0)`.as("stock"),
    })
    .from(products)
    .leftJoin(
      productSkus,
      and(eq(productSkus.productId, products.id), isNull(productSkus.deletedAt)),
    )
    .groupBy(products.id, products.name, products.categoryId, products.enabled)
    .as("inventory");
  const rules = catalogAvailability(inv.enabled, inv.variants, inv.stock);
  const low = and(rules.available, sql`${inv.stock} <= ${lowThreshold}`);
  // One row per SPU before ranking. Limit previews per queue, never the totals.
  const priority = sql<string>`case when ${rules["out-of-stock"]} then 'outOfStock' when ${low} then 'low' when ${rules.missing} then 'missing' when ${rules.unpublished} then 'unpublished' else 'normal' end`;
  const ranked = db
    .select({
      id: inv.id,
      name: inv.name,
      stock: inv.stock,
      issue: priority.as("issue"),
      position:
        sql<number>`row_number() over(partition by ${priority} order by ${inv.stock},${inv.id})`.as(
          "pos",
        ),
    })
    .from(inv)
    .where(sql`not (${rules.available}) or ${inv.stock}<=${lowThreshold}`)
    .as("ranked");
  const [groups, previews, labels] = await Promise.all([
    db
      .select({
        id: inv.categoryId,
        total: sql<number>`count(*)`,
        published: sql<number>`sum(${rules.published})`,
        available: sql<number>`sum(${rules.available})`,
        missing: sql<number>`sum(${rules.missing})`,
        outOfStock: sql<number>`sum(${rules["out-of-stock"]})`,
        low: sql<number>`sum(${low})`,
        sku: sql<number>`sum(${inv.variants})`,
        stock: sql<number>`sum(case when ${rules.available} then ${inv.stock} else 0 end)`,
      })
      .from(inv)
      .groupBy(inv.categoryId),
    db
      .select()
      .from(ranked)
      .where(sql`${ranked.position}<=5`)
      .orderBy(ranked.position),
    db.select({ id: productCategories.id, name: productCategories.name }).from(productCategories),
  ]);
  const sum = (key: Exclude<keyof (typeof groups)[number], "id">) =>
    groups.reduce((n, r) => n + Number(r[key]), 0);
  const total = sum("total"),
    published = sum("published");
  const map = new Map(groups.map((g) => [g.id, g]));
  const categories = labels.map(({ id, name }) => {
    const g = map.get(id);
    return { id, name, total: Number(g?.total ?? 0), available: Number(g?.available ?? 0) };
  });
  return {
    total,
    published,
    unpublished: total - published,
    available: sum("available"),
    sku: sum("sku"),
    stock: sum("stock"),
    missing: sum("missing"),
    low: sum("low"),
    outOfStock: sum("outOfStock"),
    lowThreshold,
    categories,
    previews: previews.map(({ id, name, issue, stock }) => ({
      id,
      name,
      issue,
      stock: Number(stock),
    })),
  };
}

function salesQueries(
  db: ReturnType<typeof getDatabase>,
  window: Awaited<ReturnType<typeof readOverviewWindow>>,
  productId?: number,
) {
  const { start, end } = window;
  const range = overviewSeries(window);
  const eligible = and(
    productId === undefined ? undefined : eq(orderItems.productId, productId),
    isNotNull(orders.paymentTime),
    ne(orders.status, OrderStatus.CANCELED),
    ne(orders.status, OrderStatus.REFUNDED),
  );
  const paid = and(eligible, reportScope(orders.paymentTime, start, end));
  // Sum line subtotals before any SKU join. Shipping and order-level adjustments are not allocated.
  const sums = {
    units: sql<number>`coalesce(sum(${orderItems.quantity}),0)`,
    amount: sql<string>`coalesce(sum(${orderItems.subtotal}),0)`,
  };
  const lines = eq(orders.id, orderItems.orderId);
  const series = (scope: typeof paid) =>
    db
      .select({
        ...sums,
        key: sql<string>`date_format(${shopTime(orders.paymentTime)},${range.pattern})`.as(
          "period_key",
        ),
      })
      .from(orderItems)
      .innerJoin(orders, lines)
      .where(scope)
      .groupBy(sql`period_key`);
  const normalize = <T extends { units: number; amount: string }>(r: T) => ({
    ...r,
    units: Number(r.units),
    amount: String(r.amount),
  });
  const timeline = async () => {
    const [trend, history] = await Promise.all([
      series(paid),
      series(and(eligible, yearAgoScope(orders.paymentTime, start, end))),
    ]);
    const points = new Map(trend.map((row) => [row.key, normalize(row)]));
    return {
      comparison: alignHistory(range.keys, history.map(normalize), (row) => row.key, {
        key: "",
        units: 0,
        amount: "0",
      }),
      trend: range.keys.map((key) => points.get(key) ?? { key, units: 0, amount: "0" }),
    };
  };

  return { sums, lines, paid, normalize, timeline };
}
export async function readProductSales(input: OverviewSelection) {
  const db = await overviewDb();
  const window = await readOverviewWindow(input.period, input.date, input.endDate);
  const { sums, lines, paid, normalize, timeline } = salesQueries(db, window);
  const top = (by: keyof typeof sums) =>
    db
      .select({
        ...sums,
        id: orderItems.productId,
        name: sql<string>`coalesce(max(${products.name}),max(${orderItems.productName}))`,
        picture: sql<string>`coalesce(max(${products.pictureUrl}),max(${orderItems.pictureUrl}))`,
        current: sql<number>`count(${products.id})`,
      })
      .from(orderItems)
      .innerJoin(orders, lines)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(paid)
      .groupBy(orderItems.productId)
      .orderBy(desc(sums[by]), orderItems.productId)
      .limit(10);
  const [[summary], points, units, amount, categories] = await Promise.all([
    db
      .select({ ...sums, count: sql<number>`count(distinct ${orderItems.productId})` })
      .from(orderItems)
      .innerJoin(orders, lines)
      .where(paid),
    timeline(),
    top("units"),
    top("amount"),
    db
      .select({ ...sums, id: products.categoryId })
      .from(orderItems)
      .innerJoin(orders, lines)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(paid)
      .groupBy(products.categoryId),
  ]);
  return {
    ...normalize(summary),
    count: Number(summary.count),
    top: { units: units.map(normalize), amount: amount.map(normalize) },
    categories: categories.map(normalize),
    ...points,
  };
}

export async function readItemReport(id: number, input?: OverviewSelection) {
  const grant = await requireCatalogReader();
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !grant.canReadCatalog ||
    !grant.canReadOverview ||
    !grant.canReadOrders
  )
    return null;
  const db = getDatabase();
  const inventory = await db
    .select({
      slug: products.slug,
      id: productSkus.id,
      name: productSkus.name,
      attributes: productSkus.attributes,
      stock: productSkus.stocks,
    })
    .from(products)
    .leftJoin(
      productSkus,
      and(eq(productSkus.productId, products.id), isNull(productSkus.deletedAt)),
    )
    .where(eq(products.id, id));
  if (!inventory.length) return null;
  const current = inventory.filter((row) => row.id !== null);
  const window = await readOverviewWindow(input?.period ?? "day", input?.date, input?.endDate);
  const { sums, lines, paid, normalize, timeline } = salesQueries(
    db,
    { ...window, selection: reportSelection(window.selection) },
    id,
  );
  const buyers = grant.canReadCustomers
    ? sql<number>`count(distinct ${orders.userId})`
    : sql<null>`null`;
  const traffic = async () => {
    if (!grant.canReadBehavior) return undefined;
    if (!overviewSeries(window, BEHAVIOR_RETENTION_DAYS).keys.length) return null;
    const refs = [String(id)],
      slug = inventory[0].slug;
    if (slug && /^[a-zA-Z0-9_-]{1,100}$/.test(slug) && !/^\d+$/.test(slug)) refs.push(slug);
    const paths = refs.flatMap((ref) => ["/products/" + ref, "/products/" + ref + "/buy"]);
    const [row] = await db
      .select({
        views: sql<number>`count(*)`,
      })
      .from(events)
      .where(
        and(
          eq(events.eventType, "page_view"),
          inArray(events.page, paths),
          reportScope(events.createdAt, window.start, window.end),
          sql`${events.createdAt} >=date_sub(now(),interval ${BEHAVIOR_RETENTION_DAYS} day)`,
        ),
      );
    return { views: Number(row.views) };
  };
  const [points, [summary], skus, behavior] = await Promise.all([
    timeline(),
    db
      .select({
        ...sums,
        orders: sql<number>`count(distinct ${orders.id})`,
        buyers,
      })
      .from(orderItems)
      .innerJoin(orders, lines)
      .where(paid),
    db
      .select({
        ...sums,
        buyers,
        id: orderItems.skuId,
        name: sql<string>`max(${orderItems.skuName})`,
      })
      .from(orderItems)
      .innerJoin(orders, lines)
      .where(paid)
      .groupBy(orderItems.skuId),
    traffic(),
  ]);
  const sold = new Map(skus.map((row) => [row.id, normalize(row)]));
  const details = current
    .map((row) => {
      const id = row.id!;
      const sale = sold.get(id);
      const units = sale?.units ?? 0;
      sold.delete(id);
      const attributes = row.attributes?.map((a) => a.value).join(" / ");
      return {
        id,
        name: row.name || attributes || "SKU",
        attributes: attributes !== row.name ? attributes : undefined,
        stock: row.stock ?? 0,
        amount: sale?.amount ?? "0.00",
        buyers: grant.canReadCustomers ? Number(sale?.buyers ?? 0) : null,
        units,
      };
    })
    .sort((a, b) => b.units - a.units || a.id - b.id);
  const history = [...sold.values()]
    .sort((a, b) => b.units - a.units || a.id - b.id)
    .map((row) => ({
      id: row.id,
      name: row.name || "SKU",
      attributes: undefined,
      stock: null,
      amount: row.amount,
      buyers: row.buyers === null ? null : Number(row.buyers),
      units: row.units,
    }));
  return {
    ...points,
    ...normalize(summary),
    orders: Number(summary.orders),
    buyers: summary.buyers === null ? null : Number(summary.buyers),
    stock: {
      variants: details.length,
      empty: details.filter((row) => row.stock <= 0).length,
      units: details.reduce((n, row) => n + row.stock, 0),
    },
    skus: [...details, ...history],
    behavior,
    today: window.today,
    selection: window.selection,
  };
}
