"use client";
import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { FitNumeric } from "@/components/ui/fit-numeric";
import { formatQuantity, formatExactCny } from "@/i18n/admin/quantity";
import type { createAdminT } from "@/i18n/admin/messages";
import Link from "next/link";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { ChartCard, HorizontalBarChart, LineChart, DonutChart } from "@/components/ui/charts";
import Decimal from "decimal.js";
import type {
  readOverview,
  readOrderOverview,
  readOrderQueue,
  readUserOverview,
} from "@/modules/admin/overview";
import { OrderStatus } from "@/enums/order";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import {
  overviewQueueStatuses,
  overviewHref,
  changeOverviewPeriod,
  type SalesPeriod,
  type OverviewSelection,
  type OverviewView,
} from "@/modules/admin/overview-contract";
import styles from "./period-toolbar.module.css";
import { OverviewCalendarPicker } from "./overview-calendar-picker";
import { useRouter } from "next/navigation";
import { loadOrderQueue, loadOrderPeriod, loadProducts, loadUsers } from "./overview-actions";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
type ProductStats = Awaited<ReturnType<typeof readOverview>>;
type OrderStats = Awaited<ReturnType<typeof readOrderOverview>>;
type AdminT = ReturnType<typeof createAdminT>;

const cardClass = "min-w-0 rounded-xl border border-neutral-200 bg-white p-5";
const metricGrid = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4";
const chartGrid =
  "grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]";

function PendingValue({ wide = false }: { wide?: boolean }) {
  return (
    <span
      className={`inline-block h-[0.9em] max-w-full rounded-md bg-[var(--admin-hover)] motion-safe:animate-pulse ${wide ? "w-32" : "w-16"}`}
      aria-hidden="true"
    />
  );
}

function Metric({
  title,
  value,
  note,
  href,
  accent = false,
}: {
  title: string;
  value?: ReactNode;
  note?: ReactNode;
  href?: string;
  accent?: boolean;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-neutral-600">{title}</h3>
        {href && (
          <ArrowRightIcon
            className="size-4 shrink-0 text-[var(--action-text)] rtl:rotate-180"
            aria-hidden="true"
          />
        )}
      </div>
      <p
        className={`mt-3 min-w-0 break-words text-[clamp(1.25rem,2.2vw,1.875rem)] font-semibold leading-tight tabular-nums [overflow-wrap:anywhere] ${accent ? "text-[var(--action-text)]" : ""}`}
      >
        {value === undefined ? (
          <PendingValue wide={accent} />
        ) : typeof value === "string" || typeof value === "number" ? (
          <FitNumeric value={value} minSize={13} />
        ) : (
          value
        )}
      </p>
      {note && <p className="mt-2 text-xs text-neutral-500">{note}</p>}
    </>
  );
  return href ? (
    <Link
      href={href}
      data-admin-overview-card
      className={`${cardClass} focus-visible:outline-2 hover:border-[var(--admin-highlight-border)]`}
    >
      {content}
    </Link>
  ) : (
    <article data-admin-overview-card className={cardClass}>
      {content}
    </article>
  );
}

export function ChartLoading({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle?: string;
  rows?: number;
}) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {rows ? (
        <div className="mt-5 space-y-2" aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => (
            <div
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_36px] items-center gap-3 rounded-lg p-2"
            >
              <div className="space-y-2">
                <PendingValue wide />
                <div className="h-2 rounded-full bg-[var(--admin-hover)] motion-safe:animate-pulse" />
              </div>
              <PendingValue />
            </div>
          ))}
        </div>
      ) : (
        <div
          className="mt-4 aspect-[640/190] rounded-xl bg-[var(--admin-hover)] motion-safe:animate-pulse"
          aria-hidden="true"
        />
      )}
    </ChartCard>
  );
}

function getPeriodLabels(t: AdminT): Record<SalesPeriod, string> {
  return {
    day: t("overview.dateDay"),
    month: t("overview.dateMonth"),
    year: t("overview.dateYear"),
    range: t("overview.dateRange"),
  };
}

function comparison(
  t: AdminT,
  value: number | string,
  previous: number | string,
  hasHistory: boolean,
) {
  if (!hasHistory) return t("overview.noHistory");
  const base = new Decimal(previous);
  if (base.isZero()) return t("overview.noBase");
  const delta = new Decimal(value).minus(base).div(base).times(100);
  return t("overview.yoy") + (delta.gt(0) ? "+" : "") + delta.toFixed(1) + "%";
}

function average(summary: OrderStats["current"]) {
  return summary.orders ? new Decimal(summary.amount).div(summary.orders) : null;
}

function OrderQueue({
  stats,
  canOpen,
}: {
  stats?: Awaited<ReturnType<typeof readOrderQueue>>;
  canOpen: boolean;
}) {
  const t = useAdminT();
  return (
    <section className="space-y-3" data-overview-order-queue aria-busy={!stats}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t("overview.operations")}</h2>
        <p className="text-xs text-neutral-500">{t("overview.queueNote")}</p>
      </div>
      <div className={metricGrid}>
        {overviewQueueStatuses.map((status) => (
          <Metric
            key={status}
            title={t(`order.status.${status}`)}
            value={stats ? (stats.find((row) => row.status === status)?.count ?? 0) : undefined}
            href={canOpen ? "/admin/orders?status=" + status : undefined}
            accent={
              status === OrderStatus.PENDING_PACKING || status === OrderStatus.PENDING_SHIPPING
            }
          />
        ))}
      </div>
    </section>
  );
}
export function PeriodToolbar({
  selection,
  today,
  view,
}: {
  selection: OverviewSelection;
  today: string;
  view: OverviewView;
}) {
  const t = useAdminT(),
    router = useRouter(),
    periods = getPeriodLabels(t);
  const [rangeError, setRangeError] = useState(false);
  const locale = useLocale();
  const go = (next: OverviewSelection) => {
    setRangeError(false);
    router.push(overviewHref(view, next), { scroll: false });
  };
  return (
    <div data-admin-collection-toolbar className={styles.toolbar}>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">{t("overview.period")}</h2>
        <p className="mt-1 text-xs text-neutral-500">{t("overview.calendarNote")}</p>
      </div>
      <div className={styles.controls} data-period={selection.period}>
        <RouteSegmentedControl
          label={t("overview.period")}
          value={selection.period}
          options={(Object.keys(periods) as SalesPeriod[]).map((value) => ({
            value,
            label: periods[value],
            href: overviewHref(view, changeOverviewPeriod(selection, value, today)),
          }))}
        />
        <div className={styles.calendar}>
          <OverviewCalendarPicker
            locale={locale}
            selection={selection}
            today={today}
            label={periods[selection.period]}
            onChange={go}
            onInvalid={() => setRangeError(true)}
          />
        </div>
        {rangeError && selection.period === "range" && (
          <p role="alert" className="col-span-full text-xs text-red-500">
            {t("overview.invalidRange")}
          </p>
        )}
      </div>
    </div>
  );
}
export function UserOverview({ stats }: { stats?: Awaited<ReturnType<typeof readUserOverview>> }) {
  const t = useAdminT();
  const locale = useLocale();
  const ranking = (by: "amount" | "units") => {
    const rows = by === "amount" ? stats?.amountRank : stats?.quantityRank;
    const title = by === "amount" ? t("overview.userSpendRank") : t("overview.userQuantityRank");
    return rows ? (
      <HorizontalBarChart
        title={title}
        subtitle={t("overview.userPeriodNote")}
        locale={locale}
        unit={by === "amount" ? "cny" : "item"}
        ranked
        emptyMessage={t("overview.noPaid")}
        data={rows.map((row) => ({
          key: row.id,
          label: (row.name || t("overview.unnamedUser")) + " · #" + row.id,
          value: by === "amount" ? Number(row.amount) : row.units,
          valueLabel: by === "amount" ? formatExactCny(locale, row.amount) : undefined,
          detail:
            by === "amount"
              ? formatQuantity(locale, row.units, "item")
              : formatExactCny(locale, row.amount),
        }))}
      />
    ) : (
      <ChartLoading title={title} subtitle={t("overview.userPeriodNote")} rows={5} />
    );
  };
  return (
    <section className="space-y-6" data-overview-users aria-busy={!stats}>
      <p className="text-sm text-neutral-500">{t("overview.userNote")}</p>
      <div className={metricGrid}>
        <Metric
          title={t("overview.registeredUsers")}
          value={stats?.registered}
          href="/admin/customers"
        />
        <Metric title={t("overview.newPeriodUsers")} value={stats?.newUsers} />

        <Metric title={t("overview.periodPaidUsers")} value={stats?.buyers} accent />
      </div>
      <div className={metricGrid}>
        <Metric
          title={t("overview.userPeriodSpend")}
          value={stats ? formatExactCny(locale, stats.amount) : undefined}
          accent
        />
        <Metric
          title={t("overview.paidOrders")}
          value={stats ? formatQuantity(locale, stats.orders, "order") : undefined}
        />
        <Metric
          title={t("overview.sold")}
          value={stats ? formatQuantity(locale, stats.units, "item") : undefined}
        />
        <Metric
          title={t("overview.userAverageSpend")}
          value={
            stats
              ? stats.buyers
                ? formatExactCny(locale, new Decimal(stats.amount).div(stats.buyers).toFixed(2))
                : "—"
              : undefined
          }
        />
      </div>
      <div className={chartGrid}>
        {ranking("amount")}
        {ranking("units")}
      </div>
      {stats ? (
        <DonutChart
          title={t("overview.genderDistribution")}
          subtitle={t("overview.genderNote")}
          locale={locale}
          unit="person"
          data={["male", "female", null].map((gender) => ({
            key: gender ?? "unspecified",
            label: t(
              gender === "male"
                ? "overview.genderMale"
                : gender === "female"
                  ? "overview.genderFemale"
                  : "overview.genderUnspecified",
            ),
            value: stats.genders.find((row) => row.gender === gender)?.count ?? 0,
          }))}
        />
      ) : (
        <ChartLoading
          title={t("overview.genderDistribution")}
          subtitle={t("overview.genderNote")}
        />
      )}
    </section>
  );
}
export function OrderOverview({
  stats,
  selection,
  showStatus = true,
}: {
  stats?: OrderStats;
  selection: OverviewSelection;
  showStatus?: boolean;
}) {
  const { period } = selection;
  const t = useAdminT();
  const locale = useLocale();
  const label =
    period === "range"
      ? selection.date + " – " + (selection.endDate ?? selection.date)
      : selection.date.slice(0, period === "year" ? 4 : period === "month" ? 7 : 10);
  const formatAmount = (value: string | number | Decimal) =>
    formatExactCny(locale, new Decimal(value).toFixed(2));
  const currentAverage = stats ? average(stats.current) : null;
  const previousAverage = stats ? average(stats.previous) : null;
  const fields = [
    {
      title: t("overview.amount"),
      current: stats?.current.amount,
      previous: stats?.previous.amount,
      value: stats ? formatAmount(stats.current.amount) : undefined,
    },
    {
      title: t("overview.paidOrders"),
      current: stats?.current.orders,
      previous: stats?.previous.orders,
      value: stats ? formatQuantity(locale, stats.current.orders, "order") : undefined,
    },
    {
      title: t("overview.sold"),
      current: stats?.current.units,
      previous: stats?.previous.units,
      value: stats ? formatQuantity(locale, stats.current.units, "item") : undefined,
    },
    {
      title: t("overview.avg"),
      current: currentAverage?.toFixed(2),
      previous: previousAverage?.toFixed(2),
      value: stats ? (currentAverage ? formatAmount(currentAverage) : "—") : undefined,
    },
  ];
  const trendTitle = label + " · " + t("overview.trend");
  const trendNote = t(
    period === "day"
      ? "overview.hourly"
      : period === "month"
        ? "overview.daily"
        : period === "year"
          ? "overview.monthly"
          : "overview.rangeBuckets",
  );
  const productTitle = label + " · " + t("overview.topProducts");
  return (
    <section aria-busy={!stats} className="space-y-6" data-overview-period-content>
      <section className="space-y-3">
        <div className={metricGrid}>
          {fields.map((field, index) => (
            <Metric
              key={field.title}
              title={field.title}
              value={field.value}
              accent={index === 0}
              note={
                stats ? (
                  field.current === undefined ? (
                    t("overview.noHistory")
                  ) : (
                    comparison(t, field.current, field.previous ?? 0, stats.previous.orders > 0)
                  )
                ) : (
                  <PendingValue wide />
                )
              }
            />
          ))}
        </div>
      </section>
      {showStatus &&
        (stats ? (
          <DonutChart
            title={t("overview.orderStatusDistribution")}
            subtitle={t("overview.orderStatusNote")}
            unit="order"
            locale={locale}
            data={stats.periodStatuses.map((row) => ({
              key: row.status,
              label: t(`order.status.${row.status}`),
              value: row.count,
            }))}
          />
        ) : (
          <ChartLoading
            title={t("overview.orderStatusDistribution")}
            subtitle={t("overview.orderStatusNote")}
          />
        ))}
      <div className={chartGrid}>
        {stats ? (
          <LineChart
            title={trendTitle}
            subtitle={trendNote}
            unit="cny"
            totalLabel={formatExactCny(locale, stats.current.amount)}
            locale={locale}
            data={stats.salesTrend.map((item) => ({
              key: item.key,
              label: item.label,
              value: Number(item.amount),
              valueLabel: formatExactCny(locale, item.amount),
              detail: t("chart.salesDetail", {
                orders: formatQuantity(locale, item.orders, "order"),
                items: formatQuantity(locale, item.units, "item"),
              }),
            }))}
            comparison={
              stats.previous.orders > 0
                ? stats.salesTrend.map((item) => Number(item.previousAmount))
                : undefined
            }
          />
        ) : (
          <ChartLoading title={trendTitle} subtitle={trendNote} />
        )}
        {stats ? (
          <HorizontalBarChart
            title={productTitle}
            subtitle={t("overview.paidRanking")}
            locale={locale}
            ranked
            emptyMessage={t("overview.noPaid")}
            data={stats.bestSellers.map((item) => ({
              key: item.id,
              label: item.name,
              value: item.quantity,
              detail: formatExactCny(locale, item.amount),
            }))}
          />
        ) : (
          <ChartLoading title={productTitle} subtitle={t("overview.paidRanking")} rows={5} />
        )}
      </div>
    </section>
  );
}

export function ProductOverview({ stats, canOpen }: { stats?: ProductStats; canOpen: boolean }) {
  const t = useAdminT();
  const locale = useLocale();
  const fields = [
    {
      title: t("overview.sellable"),
      value: stats ? stats.published - stats.missing - stats.outOfStock : undefined,
      filter: "available",
      note: t("overview.sellableNote"),
    },
    {
      title: t("overview.missingVariants"),
      value: stats?.missing,
      filter: "missing",
      note: t("overview.missingAction"),
    },
    {
      title: t("overview.stockOut"),
      value: stats?.outOfStock,
      filter: "out-of-stock",
      note: t("overview.stockNote"),
    },
    {
      title: t("overview.unpublished"),
      value: stats ? stats.total - stats.published : undefined,
      filter: "unpublished",
      note: t("overview.unpublishedAction"),
    },
  ];
  return (
    <section aria-label={t("overview.products")} aria-busy={!stats} className="space-y-6">
      {stats ? (
        <DonutChart
          title={t("overview.availability")}
          centerLabel={t("overview.availabilityRatio")}
          centerValue={
            (stats.total
              ? Math.round(
                  ((stats.published - stats.missing - stats.outOfStock) / stats.total) * 100,
                )
              : 0) + "%"
          }
          locale={locale}
          data={fields.map((field) => ({
            key: field.filter,
            label: field.title,
            value: Math.max(0, field.value ?? 0),
            href: canOpen ? "/admin/products?filter=" + field.filter : undefined,
          }))}
        />
      ) : (
        <ChartLoading title={t("overview.availability")} />
      )}
      <div className={chartGrid}>
        <section data-admin-overview-card className={cardClass}>
          <h2 className="text-lg font-semibold">{t("overview.actionProducts")}</h2>
          <p className="mt-1 text-xs text-neutral-500">{t("overview.actionProductsNote")}</p>
          <div className="mt-4 space-y-2">
            {!stats ? (
              Array.from({ length: 6 }, (_, index) => (
                <div
                  key={index}
                  className="flex h-12 items-center justify-between rounded-xl bg-[var(--admin-hover)] px-3"
                >
                  <PendingValue wide />
                  <PendingValue />
                </div>
              ))
            ) : !stats.issues.length ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                {t("overview.noStockIssues")}
              </p>
            ) : (
              stats.issues.map((issue) => {
                const content = (
                  <>
                    <span
                      className="min-w-0 flex-1 truncate text-sm font-medium"
                      title={issue.name}
                    >
                      {issue.name}
                    </span>
                    <span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-xs text-orange-800">
                      {t(issue.missing ? "overview.missingVariants" : "overview.zeroStock")}
                    </span>
                  </>
                );
                const rowClass =
                  "flex min-h-12 items-center gap-3 rounded-xl bg-[var(--admin-hover)] px-3 py-2";
                return canOpen ? (
                  <Link key={issue.id} href={`/admin/products/${issue.id}`} className={rowClass}>
                    {content}
                    <ArrowRightIcon
                      className="size-4 shrink-0 text-neutral-500 rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </Link>
                ) : (
                  <div key={issue.id} className={rowClass}>
                    {content}
                  </div>
                );
              })
            )}
          </div>
        </section>
        {stats ? (
          <HorizontalBarChart
            locale={locale}
            title={t("overview.categoryDistribution")}
            subtitle={t("overview.categoryNote")}
            portionLabel={t("overview.categoryPortion")}
            data={stats.categories.map((category) => ({
              key: category.id ?? "unknown",
              label: category.name ?? t("catalog.uncategorized"),
              value: category.total,
              portion: category.published,
              color: "#be4900",
              detail: t("overview.publishedCount", {
                n: formatQuantity(locale, category.published, "item"),
              }),
            }))}
          />
        ) : (
          <ChartLoading
            title={t("overview.categoryDistribution")}
            subtitle={t("overview.categoryNote")}
            rows={8}
          />
        )}
      </div>
    </section>
  );
}

function useLivePanel<T>(load: () => Promise<T>, initial?: T) {
  const [data, setData] = useState<T | undefined>(initial);
  const alive = useRef(false),
    busy = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    if (busy.current || !alive.current) return;
    busy.current = true;
    try {
      const value = await load();
      if (alive.current) setData(value);
    } catch {
      /* preserve last verified snapshot; fallback retries */
    } finally {
      busy.current = false;
    }
  }, [load]);
  useEffect(() => {
    if (initial === undefined) void refresh();
  }, [initial, refresh]);
  useRealtimeInvalidation("overview", refresh, {
    fallbackMs: 15000,
    connectedMs: 60000,
    initial: false,
  });
  return data;
}
export function LiveOrderQueue({ canOpen }: { canOpen: boolean }) {
  const stats = useLivePanel(loadOrderQueue);
  return <OrderQueue stats={stats} canOpen={canOpen} />;
}
export function LiveOrderPeriod({
  selection,
  initial,
  showStatus = true,
}: {
  selection: OverviewSelection;
  initial: OrderStats;
  showStatus?: boolean;
}) {
  const loader = useCallback(() => loadOrderPeriod(selection), [selection]);
  const stats = useLivePanel(loader, initial);
  return <OrderOverview stats={stats} selection={selection} showStatus={showStatus} />;
}
export function LiveProducts({ canOpen, initial }: { canOpen: boolean; initial?: ProductStats }) {
  const stats = useLivePanel(loadProducts, initial);
  return <ProductOverview stats={stats} canOpen={canOpen} />;
}
export function LiveUsers({
  initial,
  selection,
}: {
  initial: Awaited<ReturnType<typeof readUserOverview>>;
  selection: OverviewSelection;
}) {
  const loader = useCallback(() => loadUsers(selection), [selection]);
  const stats = useLivePanel(loader, initial);
  return <UserOverview stats={stats} />;
}
