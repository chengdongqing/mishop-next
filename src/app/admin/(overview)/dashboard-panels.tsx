"use client";
import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { FitNumeric } from "@/components/ui/fit-numeric";
import { formatQuantity, formatExactCny } from "@/i18n/admin/quantity";
import type { createAdminT } from "@/i18n/admin/messages";
import Link from "next/link";
import { Button, Radio } from "antd";
import SegmentedControl, { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { ChartCard, HorizontalBarChart, LineChart, DonutChart } from "@/components/ui/charts";
import Decimal from "decimal.js";
import type { readOrderOverview, readOrderQueue, readUserOverview } from "@/modules/admin/overview";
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
import { loadAccounts, loadOrderQueue, loadOrderPeriod, loadUsers } from "./overview-actions";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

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

export function Metric({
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
  canAfterSales,
  stats,
  canOpen,
}: {
  canAfterSales?: boolean;
  stats?: Awaited<ReturnType<typeof readOrderQueue>>;
  canOpen: boolean;
}) {
  const t = useAdminT();
  return (
    <section className="space-y-3" data-overview-order-queue aria-busy={!stats}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t("overview.operations")}</h2>
      </div>
      <div className={metricGrid}>
        {overviewQueueStatuses.map((status) => (
          <Metric
            key={status}
            title={
              status === OrderStatus.PENDING_PACKING
                ? t("ops.pack")
                : status === OrderStatus.PENDING_PAYMENT
                  ? t("ops.waitPayment")
                  : t("ops.waitShipping")
            }
            value={stats ? (stats.find((row) => row.status === status)?.count ?? 0) : undefined}
            href={canOpen ? "/admin/orders?status=" + status : undefined}
            accent={
              status === OrderStatus.PENDING_PACKING || status === OrderStatus.PENDING_SHIPPING
            }
          />
        ))}
        <Metric
          title={t("ops.afterSales")}
          note={t("ops.afterNote")}
          value={stats ? (stats.find((row) => row.status === "afterSales")?.count ?? 0) : undefined}
          href={canAfterSales ? "/admin/after-sales" : undefined}
        />
      </div>
    </section>
  );
}
const dayOffset = (date: string, days: number) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
export function PeriodToolbar({
  today,
  selection,
  view,
  onSelect,
}: {
  onSelect?: (selection: OverviewSelection) => void;
  view: OverviewView;
  today: string;
  selection: OverviewSelection;
}) {
  const router = useRouter(),
    t = useAdminT(),
    locale = useLocale();
  const [invalid, setInvalid] = useState(false);
  const go = (s: OverviewSelection) => {
    setInvalid(false);
    if (onSelect) return onSelect(s);
    router.push(overviewHref(view, s), { scroll: false });
  };
  const periods: Record<SalesPeriod, string> = {
    day: t("overview.dateDay"),
    month: t("overview.dateMonth"),
    year: t("overview.dateYear"),
    range: t("overview.dateRange"),
  };
  const presets = ([1, 7, 30] as const).map((days) => {
    const date = dayOffset(today, 1 - days);
    return {
      value: String(days),
      label: t(
        days === 1 ? "overview.today" : days === 7 ? "productStats.week" : "productStats.month",
      ),
      next:
        days === 1
          ? ({ period: "day", date } as const)
          : ({ period: "range", date, endDate: today } as const),
    };
  });
  const active =
    presets.find((option) => overviewHref(view, option.next) === overviewHref(view, selection))
      ?.value ?? "custom";
  return (
    <div data-admin-collection-toolbar className={styles.toolbar}>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">
          {t(
            view === "products"
              ? "productStats.performance"
              : view === "orders"
                ? "overview.period"
                : "ops.period",
          )}
        </h2>
        {view !== "products" && (
          <p className="mt-1 text-xs text-neutral-500">
            {t(view === "orders" ? "overview.calendarNote" : "ops.calendar")}
          </p>
        )}
      </div>
      <div className={styles.controls} data-period={selection.period}>
        {onSelect ? (
          <SegmentedControl
            as={Radio.Group}
            optionType="button"
            buttonStyle="solid"
            aria-label={t("ops.period")}
            value={selection.period}
            options={Object.entries(periods).map(([value, label]) => ({ value, label }))}
            onChange={(e) => go(changeOverviewPeriod(selection, e.target.value, today))}
          />
        ) : (
          <RouteSegmentedControl
            label={t("ops.period")}
            value={selection.period}
            options={(Object.keys(periods) as SalesPeriod[]).map((value) => ({
              value,
              label: periods[value],
              href: overviewHref(view, changeOverviewPeriod(selection, value, today)),
            }))}
          />
        )}
        <div className={styles.calendar}>
          <OverviewCalendarPicker
            selection={selection}
            locale={locale}
            label={periods[selection.period]}
            today={today}
            onChange={go}
            onInvalid={() => setInvalid(true)}
          />
        </div>
        <div className="col-span-full flex flex-wrap justify-end gap-1">
          {presets.map(({ value, label, next }) => (
            <Button
              key={value}
              autoInsertSpace={false}
              size="small"
              type={active === value ? "default" : "text"}
              aria-pressed={active === value}
              onClick={() => {
                if (active !== value) go(next);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        {invalid && selection.period === "range" && (
          <p role="alert" className="col-span-full text-xs text-red-500">
            {t("overview.invalidRange")}
          </p>
        )}
      </div>
    </div>
  );
}
export function AccountSnapshot() {
  const stats = useLivePanel(loadAccounts),
    t = useAdminT(),
    locale = useLocale();
  const fmt = (value?: number | null) =>
    value === null
      ? "—"
      : value === undefined
        ? undefined
        : formatQuantity(locale, value, "person");
  return (
    <section data-account-snapshot aria-busy={!stats} className="space-y-3">
      <h2 className="text-lg font-semibold">{t("ops.accounts")}</h2>
      <div className={metricGrid}>
        <Metric
          title={t("ops.registered")}
          value={fmt(stats?.registered)}
          href="/admin/customers"
        />
        <Metric
          title={t("ops.admins")}
          value={fmt(stats?.admins)}
          note={t(stats?.admins === null ? "ops.restricted" : "ops.subset")}
          href={stats && stats.admins !== null ? "/admin/system/admins" : undefined}
        />
        <Metric title={t("ops.enabled")} value={fmt(stats?.enabled)} />
        <Metric title={t("ops.disabled")} value={fmt(stats?.disabled)} />
      </div>
    </section>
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
          href:
            Number.isSafeInteger(row.id) && row.id > 0 ? "/admin/customers/" + row.id : undefined,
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
  const [mode, setMode] = useState<"amount" | "units">("amount");
  const people = (value?: number) =>
    value === undefined ? undefined : formatQuantity(locale, value, "person");
  return (
    <section className="space-y-4" data-overview-users aria-busy={!stats}>
      <p className="text-sm text-neutral-500">{t("ops.customerNote")}</p>
      <div className={metricGrid}>
        <Metric title={t("ops.new")} value={people(stats?.newUsers)} />
        <Metric title={t("ops.buyers")} value={people(stats?.buyers)} accent />
        <Metric title={t("ops.repeat")} value={people(stats?.repeat)} note={t("ops.repeatNote")} />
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
        {stats ? (
          <LineChart
            calendarAxis
            title={t("ops.growth")}
            comparison={stats.comparison}
            subtitle={stats.comparison ? undefined : t("overview.noHistory")}
            unit="person"
            locale={locale}
            data={stats.trend.map((row) => ({
              ...row,
              label: row.key,
              axisLabel: row.key.length === 10 ? row.key.slice(5) : row.key,
            }))}
          />
        ) : (
          <ChartLoading title={t("ops.growth")} />
        )}
        <div className="flex min-w-0 flex-col items-start gap-4 [&>section]:w-full">
          <SegmentedControl
            as={Radio.Group}
            optionType="button"
            buttonStyle="solid"
            aria-label={t("ops.rank")}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            options={[
              { value: "amount", label: t("overview.amount") },
              { value: "units", label: t("overview.sold") },
            ]}
          />
          {ranking(mode)}
        </div>
      </div>
    </section>
  );
}
function OrderHours({ rows }: { rows: OrderStats["distribution"] }) {
  const t = useAdminT(),
    locale = useLocale();
  const [mode, setMode] = useState<"orders" | "people">("orders");
  const unit = mode === "orders" ? "order" : "person";
  const other = mode === "orders" ? "people" : "orders";
  const peak = Math.max(0, ...rows.map((row) => row[mode] ?? 0));
  const peaks = rows.filter((row) => row[mode] === peak);
  return (
    <div className="flex min-w-0 flex-col items-start gap-4 [&>section]:w-full">
      <SegmentedControl
        as={Radio.Group}
        optionType="button"
        buttonStyle="solid"
        aria-label={t("ops.hours")}
        value={mode}
        options={[
          { value: "orders", label: t("ops.placed") },
          { value: "people", label: t("ops.people") },
        ]}
        onChange={(e) => setMode(e.target.value)}
      />
      <LineChart
        calendarAxis
        observedCount={rows.filter((row) => row.orders !== null).length}
        title={t("ops.hours")}
        subtitle={t("ops.hourNote")}
        unit={unit}
        locale={locale}
        totalLabel={
          peak
            ? t("ops.peak") +
              " · " +
              peaks[0].label +
              (peaks.length > 1 ? " +" + (peaks.length - 1) : "") +
              " · " +
              formatQuantity(locale, peak, unit)
            : t("chart.empty")
        }
        data={rows.map((row) => ({
          key: row.label,
          label: row.label,
          value: row[mode] ?? 0,
          valueLabel: row[mode] === null ? t("ops.future") : undefined,
          detail:
            row[mode] === null
              ? undefined
              : t(mode === "orders" ? "ops.people" : "ops.placed") +
                " " +
                formatQuantity(locale, row[other] ?? 0, mode === "orders" ? "person" : "order"),
        }))}
      />
    </div>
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
      title: t("ops.paidOrders"),
      current: stats?.current.orders,
      previous: stats?.previous.orders,
      value: stats ? formatQuantity(locale, stats.current.orders, "order") : undefined,
    },
    {
      title: t("ops.avg"),
      current: currentAverage?.toFixed(2),
      previous: previousAverage?.toFixed(2),
      value: stats ? (currentAverage ? formatAmount(currentAverage) : "—") : undefined,
    },
    {
      title: t("overview.sold"),
      current: stats?.current.units,
      previous: stats?.previous.units,
      value: stats ? formatQuantity(locale, stats.current.units, "item") : undefined,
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

  return (
    <section aria-busy={!stats} className="space-y-6" data-overview-period-content>
      <section className="space-y-3">
        <p className="text-sm text-neutral-500">{t("ops.paymentNote")}</p>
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
      <div className={chartGrid}>
        {stats ? (
          <LineChart
            calendarAxis
            title={trendTitle}
            subtitle={trendNote}
            unit="cny"
            totalLabel={formatExactCny(locale, stats.current.amount)}
            locale={locale}
            data={stats.salesTrend.map((item) => ({
              key: item.key,
              label: item.label,
              axisLabel: item.label.length === 10 ? item.label.slice(5) : item.label,
              value: Number(item.amount),
              valueLabel: formatExactCny(locale, item.amount),
              detail: t("chart.salesDetail", {
                orders: formatQuantity(locale, item.orders, "order"),
                items: formatQuantity(locale, item.units, "item"),
              }),
            }))}
            comparison={
              stats.previous.orders > 0
                ? stats.salesTrend.map((item) =>
                    item.label.endsWith("-02-29") ? null : Number(item.previousAmount),
                  )
                : undefined
            }
          />
        ) : (
          <ChartLoading title={trendTitle} subtitle={trendNote} />
        )}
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
      </div>
      {stats ? (
        <OrderHours rows={stats.distribution} />
      ) : (
        <ChartLoading title={t("ops.hours")} subtitle={t("ops.hourNote")} />
      )}
    </section>
  );
}

export function useLivePanel<T>(load: () => Promise<T>, initial?: T) {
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
export function LiveOrderQueue({
  canOpen,
  canAfterSales,
}: {
  canOpen: boolean;
  canAfterSales?: boolean;
}) {
  const stats = useLivePanel(loadOrderQueue);
  return <OrderQueue stats={stats} canOpen={canOpen} canAfterSales={canAfterSales} />;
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
