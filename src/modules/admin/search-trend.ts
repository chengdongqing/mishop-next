import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents as events } from "@/lib/schema";
import { BEHAVIOR_RETENTION_DAYS } from "@/modules/analytics/policy";
import { and, eq, gte, count, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { readOverviewWindow, reportScope, shopTime } from "./overview-window";
import { overviewSeries, type OverviewSelection } from "./overview-contract";

/** Only consented nonempty keyword result-page visits are recorded.
 * Generic /search page views are not interchangeable with a search. */
export async function readProductSearchTrend(input: OverviewSelection) {
  const reader = await requireCatalogReader("/admin?view=products");
  if (!reader.canReadOverview || !reader.canReadBehavior) forbidden();
  const window = await readOverviewWindow(input.period, input.date, input.endDate);
  const series = overviewSeries(window, BEHAVIOR_RETENTION_DAYS);
  const db = getDatabase();
  const scope = and(
    eq(events.eventType, "search"),
    eq(events.page, "/search"),
    gte(events.createdAt, sql`date_sub(now(),interval ${BEHAVIOR_RETENTION_DAYS} day)`),
  );
  if (!series.keys.length) return { points: [] as { key: string; value: number }[] };
  const [[first], rows] = await Promise.all([
    db
      .select({
        first: sql<string | null>`date_format(min(${shopTime(events.createdAt)}),'%Y-%m-%d %H:00')`,
      })
      .from(events)
      .where(scope),
    db
      .select({
        key: sql<string>`date_format(${shopTime(events.createdAt)},${series.pattern})`.as(
          "search_bucket",
        ),
        value: count(),
      })
      .from(events)
      .where(and(scope, reportScope(events.createdAt, window.start, window.end)))
      .groupBy(sql`search_bucket`),
  ]);
  if (!first?.first) return { points: [] as { key: string; value: number }[] };
  // Do not show zero for dates before tracking has evidence of being active.
  const firstDate = first.first.slice(0, 10);
  const firstKey =
    series.pattern === "%H:00"
      ? window.start < firstDate
        ? "99:00"
        : window.start === firstDate
          ? first.first.slice(11)
          : "00:00"
      : first.first.slice(0, series.pattern === "%Y-%m" ? 7 : 10);
  const counts = new Map(rows.map((row) => [row.key, Number(row.value)]));
  return {
    points: series.keys
      .filter((key) => key >= firstKey)
      .map((key) => ({ key, value: counts.get(key) ?? 0 })),
  };
}
