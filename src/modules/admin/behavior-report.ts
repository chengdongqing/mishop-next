import { reportScope, shopTime } from "./overview-window";
import { createProductUrl } from "@/lib/utils";
import { BEHAVIOR_RETENTION_DAYS } from "@/modules/analytics/policy";
import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents as events, productSkus, products } from "@/lib/schema";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";

import { readOverviewWindow } from "./overview-window";
import { overviewSeries, rangeDays, type OverviewSelection } from "./overview-contract";
export async function readBehaviorReport(
  customer?: number,
  requestedPage = 1,
  selection?: OverviewSelection,
) {
  const individual = customer !== undefined;
  if (individual && (!Number.isSafeInteger(customer) || customer! <= 0))
    throw Error("客户编号无效");
  const grant = await requireCatalogReader(
    individual ? "/admin/customers/" + customer : "/admin?view=behavior",
  );
  // Date filters are optional and never determine the authorization scope.
  if (!grant.canReadBehavior || (individual ? !grant.canReadCustomers : !grant.canReadOverview))
    forbidden();
  const db = getDatabase(),
    days = customer ? BEHAVIOR_RETENTION_DAYS : 7;
  const range = selection
    ? await readOverviewWindow(selection.period, selection.date, selection.endDate)
    : undefined;
  const scope = and(
    gte(
      events.createdAt,
      sql`date_sub(now(),interval ${range ? BEHAVIOR_RETENTION_DAYS : days} day)`,
    ),
    range ? reportScope(events.createdAt, range.start, range.end) : undefined,
    customer ? eq(events.userId, customer) : undefined,
  );
  const [summary] = await db
    .select({
      views: sql<number>`coalesce(sum(case when ${events.eventType}='page_view' then 1 else 0 end),0)`,
      clicks: sql<number>`coalesce(sum(case when ${events.eventType} in ('product_click','search_result_click') then 1 else 0 end),0)`,
      dwell: sql<number>`coalesce(sum(case when ${events.eventType}='dwell' then ${events.durationSeconds} else 0 end),0)`,
      adds: sql<number>`coalesce(sum(case when ${events.eventType}='add_to_cart' then 1 else 0 end),0)`,
      visits: sql<number>`count(distinct case when ${events.eventType}='page_view' then ${events.userId} end)`,
      viewedProduct: sql<number>`count(distinct case when ${events.eventType}='page_view' and ${events.page} like '/products/%' then ${events.userId} end)`,
      addedUsers: sql<number>`count(distinct case when ${events.eventType}='add_to_cart' then ${events.userId} end)`,
      checkout: sql<number>`count(distinct case when ${events.eventType}='page_view' and ${events.page}='/cart/checkout' then ${events.userId} end)`,
    })
    .from(events)
    .where(scope);
  const pages = await db
    .select({
      page: events.page,
      views: sql<number>`coalesce(sum(case when ${events.eventType}='page_view' then 1 else 0 end),0)`,
      duration: sql<number>`coalesce(sum(case when ${events.eventType}='dwell' then ${events.durationSeconds} else 0 end),0)`,
    })
    .from(events)
    .where(
      and(
        scope,
        customer
          ? sql`${events.page} is not null and ${events.eventType} in ('page_view','dwell')`
          : and(sql`${events.page} is not null`, eq(events.eventType, "page_view")),
      ),
    )
    .groupBy(events.page)
    .orderBy(
      desc(
        customer
          ? sql`sum(case when ${events.eventType}='dwell' then ${events.durationSeconds} else 0 end)`
          : sql`sum(case when ${events.eventType}='page_view' then 1 else 0 end)`,
      ),
      events.page,
    )
    .limit(10);
  const trend: { key: string; value: number }[] = [];
  const clicks: { href?: string; key: string; label: string; value: number }[] = [];
  if (!individual && range) {
    const series = overviewSeries(range, BEHAVIOR_RETENTION_DAYS);
    // Click events carry destination paths, not SKU ids. Resolve both current
    // slugs and numeric IDs, folding buy, specs and reviews into one product.
    const token = sql<string>`substring_index(substring(${events.page},11),'/',1)`;
    const paths = db
      .select({ token: token.as("route_token"), hits: sql<number>`count(*)`.as("hits") })
      .from(events)
      .where(
        and(
          scope,
          inArray(events.eventType, ["product_click", "search_result_click"]),
          sql`${events.page} like '/products/%'`,
        ),
      )
      .groupBy(sql`route_token`)
      .as("paths");
    const key = sql<string>`coalesce(concat('id:',${products.id}),concat('path:',${paths.token}))`;
    const [views, rank] = await Promise.all([
      db
        .select({
          bucket: sql<string>`date_format(${shopTime(events.createdAt)},${series.pattern})`.as(
            "view_bucket",
          ),
          value: count(),
        })
        .from(events)
        .where(and(scope, eq(events.eventType, "page_view")))
        .groupBy(sql`view_bucket`),
      db
        .select({
          key: key.as("product_key"),
          publicId: sql<
            number | null
          >`max(case when ${products.enabled}=1 then ${products.id} end)`,
          slug: sql<string | null>`max(${products.slug})`,
          label: sql<string>`coalesce(max(${products.name}),concat('/products/',max(${paths.token})))`,
          value: sql<number>`sum(${paths.hits})`,
        })
        .from(paths)
        .leftJoin(
          products,
          sql`case when ${paths.token} regexp '^[0-9]+$' then ${products.id}=cast(${paths.token} as unsigned) else ${products.slug}=${paths.token} end`,
        )
        .groupBy(sql`product_key`)
        .orderBy(desc(sql`sum(${paths.hits})`), sql`product_key`)
        .limit(10),
    ]);
    const byKey = new Map(views.map((row) => [row.bucket, Number(row.value)]));
    for (const key of series.keys) trend.push({ key, value: byKey.get(key) ?? 0 });
    for (const { key, label, value, publicId, slug } of rank) {
      const id = Number(publicId);
      const usable = slug && /^[a-zA-Z0-9_-]{1,100}$/.test(slug) && !/^\d+$/.test(slug);
      const href =
        Number.isSafeInteger(id) && id > 0
          ? createProductUrl({ id, slug: usable ? slug : null }) + "/buy"
          : undefined;
      clicks.push({ key, label, value: Number(value), href });
    }
  }
  const recentPageSize = 20;
  const recentTotal = customer
    ? (await db.select({ total: count() }).from(events).where(scope))[0].total
    : 0;
  const recentPage = Math.max(1, Math.min(requestedPage, Math.ceil(recentTotal / recentPageSize)));
  const recent = customer
    ? await db
        .select({
          id: events.id,
          type: events.eventType,
          page: events.page,
          time: events.createdAt,
          skuId: events.skuId,
          product: products.name,
          sku: productSkus.name,
          quantity: events.quantity,
          duration: events.durationSeconds,
        })
        .from(events)
        .leftJoin(productSkus, eq(productSkus.id, events.skuId))
        .leftJoin(products, eq(products.id, productSkus.productId))
        .where(scope)
        .orderBy(desc(events.id))
        .limit(recentPageSize)
        .offset((recentPage - 1) * recentPageSize)
    : [];
  return {
    days: range
      ? Math.min(BEHAVIOR_RETENTION_DAYS, Math.max(1, rangeDays(range.start, range.end) - 1))
      : days,
    summary,
    trend,
    clicks,
    pages,
    recent,
    recentTotal,
    recentPage,
    recentPageSize,
  };
}
