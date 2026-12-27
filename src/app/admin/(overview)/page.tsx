import { getLocale } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import AdminPageHeader from "@/components/admin/page-header";
import { formatQuantity } from "@/i18n/admin/quantity";
import { getAdminT } from "@/i18n/admin/server";
import type { createAdminT } from "@/i18n/admin/messages";
import Link from "next/link";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { redirect, forbidden } from "next/navigation";
import { ChartCard, HorizontalBarChart, LineChart } from "@/components/ui/charts";
import Decimal from "decimal.js";
import BehaviorPanel from "../behavior-panel";
import { BehaviorMetrics, BehaviorSummaryHeader } from "../behavior-panel-view";
import { requireCatalogReader } from "@/modules/admin/catalog";
import {
  readOverview,
  readOrderOverview,
  overviewQueueStatuses,
  type SalesPeriod,
} from "@/modules/admin/overview";
import { ArrowRightIcon } from "@heroicons/react/24/outline";
import { OrderStatus } from "@/enums/order";

export const metadata = { title: "运营总览 · 商城管理", robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; period?: string | string[] }>;
}) {
  const t = await getAdminT();
  const { view, period: rawPeriod } = await searchParams;
  const showBehavior = view === "behavior";
  const showOrders = view !== "products" && !showBehavior;
  const reader = await requireCatalogReader();
  if (!reader.canReadOverview) {
    if (reader.canReadCatalog) redirect("/admin/products");
    if (reader.canReadOrders) redirect("/admin/orders");
    if (reader.canReadCustomers) redirect("/admin/customers");
    if (reader.canManageContent) redirect("/admin/home");
    if (reader.canManageVideos) redirect("/admin/videos");
    if (reader.canManageReviews) redirect("/admin/reviews");
    forbidden();
  }
  if (showBehavior && !reader.canReadBehavior) forbidden();
  const canOpen = showOrders ? !!reader.canReadOrders : !!reader.canReadCatalog;
  const period: SalesPeriod = rawPeriod === "month" || rawPeriod === "year" ? rawPeriod : "day";
  return (
    <section aria-label={t("nav.overview")} className="space-y-5" data-admin-overview>
      <AdminPageHeader title={t("nav.overview")} description={t("overview.intro")} />
      <div className="mb-3">
        <RouteSegmentedControl
          label={t("overview.panel")}
          value={showOrders ? "orders" : showBehavior ? "behavior" : "products"}
          options={[
            { value: "orders", href: "/admin", label: t("overview.orders") },
            { value: "products", href: "/admin?view=products", label: t("overview.products") },
            ...(reader.canReadBehavior
              ? [{ value: "behavior", href: "/admin?view=behavior", label: t("overview.behavior") }]
              : []),
          ]}
        />
      </div>
      <Suspense
        key={showBehavior ? "behavior" : showOrders ? "orders-" + period : "products"}
        fallback={
          showBehavior ? (
            <BehaviorOverviewLoading />
          ) : showOrders ? (
            <OrderOverview period={period} canOpen={canOpen} />
          ) : (
            <ProductOverview canOpen={canOpen} />
          )
        }
      >
        <OverviewStats
          orders={showOrders}
          behavior={showBehavior}
          period={period}
          canOpen={canOpen}
        />
      </Suspense>
    </section>
  );
}

async function OverviewStats({
  orders,
  behavior,
  period,
  canOpen,
}: {
  orders: boolean;
  behavior: boolean;
  period: SalesPeriod;
  canOpen: boolean;
}) {
  if (behavior) return <BehaviorPanel />;
  return orders ? (
    <OrderOverview stats={await readOrderOverview(period)} period={period} canOpen={canOpen} />
  ) : (
    <ProductOverview stats={await readOverview()} canOpen={canOpen} />
  );
}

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
        className={`mt-3 text-3xl font-semibold leading-tight tabular-nums ${accent ? "text-[var(--action-text)]" : ""}`}
      >
        {value === undefined ? <PendingValue wide={accent} /> : value}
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

function ChartLoading({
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
  return { day: t("overview.today"), month: t("overview.month"), year: t("overview.year") };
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

async function OrderOverview({
  stats,
  period,
  canOpen,
}: {
  stats?: OrderStats;
  period: SalesPeriod;
  canOpen: boolean;
}) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const periods = getPeriodLabels(t);
  const label = periods[period];
  const formatAmount = (value: string | number | Decimal) =>
    formatQuantity(locale, Number(value), "cny");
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
  const count = (status: OrderStatus) =>
    stats ? (stats.status.find((item) => item.status === status)?.count ?? 0) : undefined;
  const trendTitle = label + t("overview.trend");
  const trendNote = t(
    period === "day"
      ? "overview.hourly"
      : period === "month"
        ? "overview.daily"
        : "overview.monthly",
  );
  const productTitle = label + " · " + t("overview.topProducts");
  return (
    <section aria-label={t("overview.orders")} aria-busy={!stats} className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{t("overview.operations")}</h2>
          <p className="text-xs text-neutral-500">{t("overview.queueNote")}</p>
        </div>
        <div className={metricGrid}>
          {overviewQueueStatuses.map((status) => (
            <Metric
              key={status}
              title={t(`order.status.${status}`)}
              value={count(status)}
              href={canOpen ? "/admin/orders?status=" + status : undefined}
              accent={
                status === OrderStatus.PENDING_PACKING || status === OrderStatus.PENDING_SHIPPING
              }
            />
          ))}
        </div>
      </section>
      <section className="space-y-3">
        <div
          data-admin-collection-toolbar
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-3"
        >
          <div>
            <h2 className="text-lg font-semibold">{t("overview.performance")}</h2>
            <p className="mt-1 text-xs text-neutral-500">{t("overview.yoyRule")}</p>
          </div>
          <RouteSegmentedControl
            label={t("overview.period")}
            value={period}
            options={(Object.keys(periods) as SalesPeriod[]).map((value) => ({
              value,
              label: periods[value],
              href: value === "day" ? "/admin" : "/admin?view=orders&period=" + value,
            }))}
          />
        </div>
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
            title={trendTitle}
            subtitle={trendNote}
            unit="cny"
            locale={locale}
            data={stats.salesTrend.map((item) => ({
              key: item.key,
              label: item.label,
              value: Number(item.amount),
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
              detail: formatQuantity(locale, Number(item.amount), "cny"),
            }))}
          />
        ) : (
          <ChartLoading title={productTitle} subtitle={t("overview.paidRanking")} rows={5} />
        )}
      </div>
    </section>
  );
}

async function ProductOverview({ stats, canOpen }: { stats?: ProductStats; canOpen: boolean }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{t("overview.availability")}</h2>
        <p className="text-sm text-neutral-500">
          {t("overview.allProducts")}{" "}
          <strong className="text-neutral-900 tabular-nums">
            {stats?.total ?? <PendingValue />}
          </strong>
        </p>
      </div>
      <div className={metricGrid}>
        {fields.map((field, index) => (
          <Metric
            key={field.filter}
            title={field.title}
            value={field.value}
            note={field.note}
            accent={index === 1 || index === 2}
            href={canOpen ? "/admin/products?filter=" + field.filter : undefined}
          />
        ))}
      </div>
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

async function BehaviorOverviewLoading() {
  const t = await getAdminT();
  return (
    <section aria-busy="true" className="space-y-4">
      <div className="space-y-3">
        <BehaviorSummaryHeader />
        <BehaviorMetrics />
      </div>
      <ChartLoading title={t("behavior.ranking")} subtitle={t("behavior.rankNote")} rows={5} />
    </section>
  );
}
