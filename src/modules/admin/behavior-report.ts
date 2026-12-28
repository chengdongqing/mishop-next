import { BEHAVIOR_RETENTION_DAYS } from "@/modules/analytics/policy";
import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents as events, productSkus, products } from "@/lib/schema";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";

import { readOverviewWindow } from "./overview-window";
import { rangeDays, type OverviewSelection } from "./overview-contract";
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
    range
      ? sql`${events.createdAt} >= ${range.start} and ${events.createdAt} < ${range.end} and ${events.createdAt} <= now()`
      : undefined,
    customer ? eq(events.userId, customer) : undefined,
  );
  const [summary] = await db
    .select({
      views: sql<number>`coalesce(sum(case when ${events.eventType}='page_view' then 1 else 0 end),0)`,
      clicks: sql<number>`coalesce(sum(case when ${events.eventType}='product_click' then 1 else 0 end),0)`,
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
      and(scope, sql`${events.page} is not null and ${events.eventType} in ('page_view','dwell')`),
    )
    .groupBy(events.page)
    .orderBy(
      desc(
        sql`sum(case when ${events.eventType}='dwell' then ${events.durationSeconds} else 0 end)`,
      ),
      events.page,
    )
    .limit(10);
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
    pages,
    recent,
    recentTotal,
    recentPage,
    recentPageSize,
  };
}
