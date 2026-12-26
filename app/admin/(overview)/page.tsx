import { getLocale } from "next-intl/server";
import { formatQuantity } from "@/i18n/admin/quantity";
import { getAdminT } from "@/i18n/admin/server";
import type { createAdminT } from "@/i18n/admin/messages";
import Link from "next/link";
import SegmentedControl from "@/components/ui/segmented-control";
import { redirect, forbidden } from "next/navigation";
import {
  ColumnChart,
  DonutChart,
  HorizontalBarChart,
  LineChart,
  StackedChart,
} from "@/components/ui/charts";
import Decimal from "decimal.js";
import BehaviorPanel from "../behavior-panel";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readOverview, readOrderOverview, type SalesPeriod } from "@/modules/admin/overview";
import { CubeIcon, CheckCircleIcon, ArchiveBoxXMarkIcon } from "@heroicons/react/24/outline";

export const metadata = { title: "运营总览 · 商城管理", robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; period?: string | string[] }>;
}) {
  const [t, _unusedLocale] = await Promise.all([getAdminT(), getLocale()]);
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
  const period: SalesPeriod = rawPeriod === "month" || rawPeriod === "year" ? rawPeriod : "day";
  return (
    <section aria-labelledby="overview-title" className="space-y-5">
      <div className="relative flex items-end justify-between overflow-hidden rounded-2xl border admin-page-hero admin-page-hero-soft px-6 py-6">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
            {t("overview.crumb")}
          </p>
          <h1 id="overview-title" className="text-3xl font-semibold tracking-tight">
            {t("nav.overview")}
          </h1>
          <p className="mt-2 text-neutral-600">{t("overview.intro")}</p>
        </div>
      </div>
      <SegmentedControl
        as="nav"
        accent="primary"
        aria-label={t("overview.panel")}
        className="flex gap-2 rounded-xl border border-neutral-200 bg-white p-2"
      >
        <Link
          href="/admin"
          scroll={false}
          aria-current={showOrders ? "page" : undefined}
          className={
            "rounded-lg px-5 py-3 text-sm font-semibold transition-colors " +
            (showOrders ? "bg-orange-50 text-[#ae4200]" : "text-neutral-600 hover:bg-neutral-100")
          }
        >
          {t("overview.orders")}
        </Link>
        <Link
          href="/admin?view=products"
          scroll={false}
          aria-current={view === "products" ? "page" : undefined}
          className={
            "rounded-lg px-5 py-3 text-sm font-semibold transition-colors " +
            (view === "products"
              ? "bg-orange-50 text-[#ae4200]"
              : "text-neutral-600 hover:bg-neutral-100")
          }
        >
          {t("overview.products")}
        </Link>
        {reader.canReadBehavior && (
          <Link
            href="/admin?view=behavior"
            scroll={false}
            aria-current={showBehavior ? "page" : undefined}
            className={
              "rounded-lg px-5 py-3 text-sm font-semibold transition-colors " +
              (showBehavior
                ? "bg-orange-50 text-[#ae4200]"
                : "text-neutral-600 hover:bg-neutral-100")
            }
          >
            {t("overview.behavior")}
          </Link>
        )}
      </SegmentedControl>
      {showBehavior ? (
        <BehaviorPanel />
      ) : showOrders ? (
        <OrderOverview stats={await readOrderOverview(period)} />
      ) : (
        <ProductOverview stats={await readOverview()} />
      )}
    </section>
  );
}
async function ProductOverview({ stats }: { stats: Overview }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const metrics = [
    {
      label: t("overview.allProducts"),
      value: stats.total,
      note: t("overview.allNote"),
      Icon: CubeIcon,
      color: "bg-neutral-100 text-neutral-700",
    },
    {
      label: t("overview.published"),
      value: stats.published,
      note: t("overview.publishedNote"),
      Icon: CheckCircleIcon,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: t("overview.sellable"),
      value: Math.max(0, stats.published - stats.missing - stats.outOfStock),
      note: t("overview.sellableNote"),
      Icon: CubeIcon,
      color: "bg-green-50 text-green-700",
    },
    {
      label: t("overview.stockOut"),
      value: stats.outOfStock,
      note: t("overview.stockNote"),
      Icon: ArchiveBoxXMarkIcon,
      color: "bg-amber-50 text-amber-800",
    },
  ];
  const ratio = stats.total ? Math.round((stats.published * 100) / stats.total) : 0;
  return (
    <section aria-label={t("overview.products")} className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        {metrics.map(({ label, value, note, Icon, color }) => (
          <article
            key={label}
            className="min-w-0 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between gap-1">
              <h2 className="font-medium text-neutral-600">{label}</h2>
              <span className={"grid size-8 shrink-0 place-items-center rounded-lg " + color}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-semibold tabular-nums">{value}</p>
            <p className="mt-2 text-xs text-neutral-500">{note}</p>
          </article>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-4">
        <AvailabilityChart stats={stats} />
        <CategoryChart categories={stats.categories} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <HorizontalBarChart
          locale={locale}
          title={t("overview.ranking")}
          subtitle={t("overview.rankingNote")}
          data={stats.skuRanking.map((row) => ({
            key: row.id,
            label: row.name,
            value: row.quantity,
            color: "#6366f1",
            detail: formatQuantity(locale, row.quantity, "sku"),
          }))}
        />
        <DistributionChart
          id="price-distribution"
          title={t("overview.priceBands")}
          subtitle={t("overview.priceNote")}
          labels={["¥0–99", "¥100–499", "¥500–1,999", "¥2,000+"]}
          values={stats.priceBands}
          palette={["#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"]}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">{t("overview.pending")}</h2>
          <p className="mt-1 text-sm text-neutral-500">{t("overview.pendingNote")}</p>
          <div className="mt-5 divide-y divide-neutral-200">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <h3 className="font-medium">{t("overview.checkStock")}</h3>
                <p className="mt-1 text-xs text-neutral-500">{t("overview.checkNote")}</p>
              </div>
              <Link
                href="/admin/products?filter=out-of-stock"
                className="whitespace-nowrap font-medium text-[var(--action-text)] hover:underline"
              >
                {formatQuantity(locale, stats.outOfStock, "item")} →
              </Link>
            </div>
          </div>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">{t("overview.publication")}</h2>
          <p className="mt-1 text-sm text-neutral-500">{t("overview.publicationNote")}</p>
          <p className="mt-5 text-3xl font-semibold tabular-nums">{ratio}%</p>
          <div
            role="progressbar"
            aria-label={t("overview.publishedRatio")}
            aria-valuenow={ratio}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100"
          >
            <div className="h-full rounded-full bg-[#ff6700]" style={{ width: ratio + "%" }} />
          </div>
          <div className="mt-4 flex justify-between text-sm text-neutral-600">
            <span>{t("overview.publishedCount", { n: stats.published })}</span>
            <span>{t("overview.unpublishedCount", { n: stats.total - stats.published })}</span>
          </div>
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <div className="flex justify-between text-sm">
              <span>{t("overview.skuCoverage")}</span>
              <span className="font-semibold tabular-nums">
                {stats.published
                  ? Math.round(((stats.published - stats.missing) / stats.published) * 100)
                  : 0}
                %
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-neutral-100" aria-hidden="true">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{
                  width:
                    (stats.published
                      ? ((stats.published - stats.missing) / stats.published) * 100
                      : 0) + "%",
                }}
              />
            </div>
          </div>
          <p className="mt-4 text-xs text-neutral-500">
            {stats.canPublish ? t("overview.publishPerm") : t("overview.readPerm")}
          </p>
        </section>
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-semibold">{t("overview.quick")}</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/admin/products"
            className="rounded-lg border border-neutral-200 px-4 py-3 font-medium hover:bg-neutral-50"
          >
            {t("overview.productsLink")}
          </Link>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-neutral-200 px-4 py-3 font-medium hover:bg-neutral-50"
          >
            {t("overview.storeLink")}
          </Link>
        </div>
      </section>
    </section>
  );
}

type Overview = Awaited<ReturnType<typeof readOverview>>;
type OrdersOverview = Awaited<ReturnType<typeof readOrderOverview>>;

async function AvailabilityChart({ stats }: { stats: Overview }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const ready = Math.max(0, stats.published - stats.missing - stats.outOfStock);
  return (
    <DonutChart
      locale={locale}
      title={t("overview.availability")}
      subtitle={t("overview.availabilityNote")}
      centerLabel={t("overview.availabilityRatio")}
      centerValue={(stats.total ? Math.round((ready / stats.total) * 100) : 0) + "%"}
      footer={t("overview.availabilityRule")}
      data={[
        { key: "ready", label: t("overview.availableProducts"), value: ready, color: "#10b981" },
        {
          key: "missing",
          label: t("overview.missingVariants"),
          value: stats.missing,
          color: "#ff6700",
        },
        { key: "stock", label: t("overview.zeroStock"), value: stats.outOfStock, color: "#fbbf24" },
        {
          key: "unpublished",
          label: t("overview.unpublished"),
          value: stats.total - stats.published,
          color: "#d4d4d4",
        },
      ]}
    />
  );
}
async function CategoryChart({ categories }: { categories: Overview["categories"] }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  return (
    <HorizontalBarChart
      locale={locale}
      title={t("overview.categoryDistribution")}
      subtitle={t("overview.categoryNote")}
      portionLabel={t("overview.categoryPortion")}
      data={categories.map((category) => ({
        key: category.id ?? "unknown",
        label: category.name,
        value: category.total,
        portion: category.published,
        color: "#ff6700",
        detail: t("overview.publishedCount", {
          n: formatQuantity(locale, category.published, "item"),
        }),
      }))}
    />
  );
}
async function DistributionChart({
  title,
  subtitle,
  labels,
  values,
  palette,
}: {
  id: string;
  title: string;
  subtitle: string;
  labels: string[];
  values: number[];
  palette: string[];
}) {
  const locale = await getLocale();
  return (
    <ColumnChart
      locale={locale}
      title={title}
      subtitle={subtitle}
      data={labels.map((label, i) => ({ key: label, label, value: values[i], color: palette[i] }))}
    />
  );
}
const getPeriodLabels = (t: ReturnType<typeof createAdminT>): Record<SalesPeriod, string> => ({
  day: t("overview.today"),
  month: t("overview.month"),
  year: t("overview.year"),
});
function comparison(
  t: ReturnType<typeof createAdminT>,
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
async function SalesSummary({ stats }: { stats: OrdersOverview }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const periodLabels = getPeriodLabels(t);
  const label = periodLabels[stats.period];
  const kpis = [
    {
      label: t("overview.amount"),
      value: "¥" + new Decimal(stats.today.amount).toFixed(2),
      note: t("overview.amountNote"),
    },
    {
      label: t("overview.paidOrders"),
      value: formatQuantity(locale, stats.today.orders, "order"),
      note: t("overview.paidNote"),
    },
    {
      label: t("overview.sold"),
      value: formatQuantity(locale, stats.today.units, "item"),
      note: t("overview.soldNote"),
    },
  ];
  const compare = [
    {
      label: label + t("overview.amount"),
      value: "¥" + new Decimal(stats.current.amount).toFixed(2),
      previous: "¥" + new Decimal(stats.previous.amount).toFixed(2),
      change: comparison(t, stats.current.amount, stats.previous.amount, stats.previous.orders > 0),
    },
    {
      label: label + t("overview.paidOrders"),
      value: formatQuantity(locale, stats.current.orders, "order"),
      previous: formatQuantity(locale, stats.previous.orders, "order"),
      change: comparison(t, stats.current.orders, stats.previous.orders, stats.previous.orders > 0),
    },
    {
      label: label + t("overview.sold"),
      value: formatQuantity(locale, stats.current.units, "item"),
      previous: formatQuantity(locale, stats.previous.units, "item"),
      change: comparison(t, stats.current.units, stats.previous.units, stats.previous.orders > 0),
    },
  ];
  return (
    <section aria-label={t("overview.kpis")} className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{t("overview.todayKpis")}</h2>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800">
          {t("overview.live")}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {kpis.map((item, index) => (
          <article
            key={item.label}
            className={
              "rounded-2xl border p-5 shadow-sm " +
              (index === 0 ? "admin-metric-highlight" : "border-neutral-200 bg-white")
            }
          >
            <h3 className="text-sm font-semibold text-neutral-700">{item.label}</h3>
            <p
              className={
                "mt-4 text-3xl font-semibold tracking-tight tabular-nums " +
                (index === 0 ? "text-[#ae4200]" : "text-neutral-900")
              }
            >
              {item.value}
            </p>
            <p className="mt-2 text-xs text-neutral-500">{item.note}</p>
          </article>
        ))}
      </div>
      <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-3">
        <h3 className="px-2 font-semibold">{t("overview.performance")}</h3>
        <SegmentedControl
          as="nav"
          aria-label={t("overview.period")}
          className="flex gap-1 rounded-lg bg-neutral-100 p-1"
        >
          {(Object.keys(periodLabels) as SalesPeriod[]).map((period) => (
            <Link
              key={period}
              href={period === "day" ? "/admin" : "/admin?view=orders&period=" + period}
              scroll={false}
              aria-current={stats.period === period ? "page" : undefined}
              className={
                "rounded-md px-4 py-2 text-sm font-medium " +
                (stats.period === period
                  ? "bg-white text-[#ae4200] shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900")
              }
            >
              {periodLabels[period]}
            </Link>
          ))}
        </SegmentedControl>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {compare.map((item) => (
          <article
            key={item.label}
            className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
          >
            <h3 className="text-sm text-neutral-600">{item.label}</h3>
            <p className="mt-2 text-xl font-semibold tabular-nums">{item.value}</p>
            <p className="mt-2 text-xs font-medium text-neutral-600">{item.change}</p>
            {stats.previous.orders > 0 && (
              <p className="mt-1 text-[11px] text-neutral-500">
                {t("overview.lastYear", { n: item.previous })}
              </p>
            )}
          </article>
        ))}
      </div>
      <p className="text-xs text-neutral-500">{t("overview.yoyRule")}</p>
    </section>
  );
}
async function OrderOverview({ stats }: { stats: OrdersOverview }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const periodLabels = getPeriodLabels(t);
  const statusColors = ["#f59e0b", "#f97316", "#6366f1", "#06b6d4", "#10b981", "#a3a3a3"];
  const completed = stats.status.find((item) => item.status === "completed")?.count ?? 0;
  const pending = stats.status
    .filter((item) =>
      ["pending_packing", "pending_shipping", "pending_delivery"].includes(item.status),
    )
    .reduce((sum, item) => sum + item.count, 0);
  const payment = stats.status.find((item) => item.status === "pending_payment")?.count ?? 0;
  const m = [
    {
      label: t("overview.totalOrders"),
      value: stats.total,
      note: t("overview.totalNote"),
      color: "text-neutral-900",
    },
    {
      label: t("overview.unpaid"),
      value: payment,
      note: t("overview.unpaidNote"),
      color: "text-amber-700",
    },
    {
      label: t("overview.fulfillment"),
      value: pending,
      note: t("overview.fulfillNote"),
      color: "text-indigo-700",
    },
    {
      label: t("overview.complete"),
      value: completed,
      note: t("overview.completeNote"),
      color: "text-emerald-700",
    },
  ];
  const latest = stats.trend[stats.trend.length - 1]?.count ?? 0;
  return (
    <section aria-labelledby="order-overview-title" className="space-y-4">
      <SalesSummary stats={stats} />
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-4">
        <LineChart
          locale={locale}
          title={periodLabels[stats.period] + t("overview.trend")}
          subtitle={
            stats.period === "day"
              ? t("overview.hourly")
              : stats.period === "month"
                ? t("overview.daily")
                : t("overview.monthly")
          }
          unit="cny"
          data={stats.salesTrend.map((item) => ({
            key: item.key,
            label: item.label,
            value: Number(item.amount),
            detail:
              t("chart.salesDetail", {
                orders: formatQuantity(locale, item.orders, "order"),
                items: formatQuantity(locale, item.units, "item"),
              }) +
              (stats.previous.orders > 0
                ? " · " +
                  t("chart.previousAmount", {
                    amount: formatQuantity(locale, Number(item.previousAmount), "cny"),
                  })
                : ""),
          }))}
          comparison={
            stats.previous.orders > 0
              ? stats.salesTrend.map((item) => Number(item.previousAmount))
              : undefined
          }
        />
        <Ranking
          title={periodLabels[stats.period] + t("overview.topProducts")}
          subtitle={t("overview.paidRanking")}
          rows={stats.bestSellers.map((item) => ({
            key: item.id,
            label: item.name,
            value: item.quantity,
            detail: t("overview.productAmount") + item.amount,
          }))}
        />
      </div>
      <div className="flex items-end justify-between">
        <div>
          <h2 id="order-overview-title" className="text-2xl font-semibold">
            {t("overview.operations")}
          </h2>
          <p className="mt-1 text-sm text-neutral-500">{t("overview.weekNote")}</p>
        </div>
        <span className="text-xs text-neutral-500">
          {t("overview.newToday")}{" "}
          <strong className="text-neutral-900 tabular-nums">
            {formatQuantity(locale, latest, "order")}
          </strong>
        </span>
      </div>
      <div className="grid grid-cols-4 gap-4">
        {m.map((item) => (
          <article
            key={item.label}
            className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
          >
            <h3 className="text-sm font-medium text-neutral-600">{item.label}</h3>
            <p className={"mt-3 text-3xl font-semibold tabular-nums " + item.color}>{item.value}</p>
            <p className="mt-2 text-xs text-neutral-500">{item.note}</p>
          </article>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4">
        <LineChart
          locale={locale}
          title={t("overview.weekTrend")}
          subtitle={t("overview.weekChartNote")}
          unit="order"
          data={stats.trend.map((item) => ({
            key: item.date,
            label: item.date,
            axisLabel: item.date.slice(5).replace("-", "/"),
            value: item.count,
          }))}
        />
        <StackedChart
          locale={locale}
          title={t("overview.statusBreakdown")}
          subtitle={t("overview.statusNote")}
          unit="order"
          data={stats.status.map((item, i) => ({
            key: item.status,
            label: t(`order.status.${item.status}`),
            value: item.count,
            color: statusColors[i],
          }))}
          footer={
            <div className="mt-5 border-t border-neutral-100 pt-4">
              <p className="text-xs text-neutral-500">{t("overview.paidAmountNote")}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">¥{stats.paidAmount}</p>
            </div>
          }
        />
      </div>
      <div className="grid grid-cols-2 items-start gap-4">
        <Ranking
          title={periodLabels[stats.period] + t("overview.topBuyers")}
          subtitle={t("overview.paidRanking")}
          rows={stats.customers.map((item) => ({
            key: item.id,
            label: item.name + "（#" + item.id + "）",
            value: item.quantity,
            detail:
              formatQuantity(locale, item.orders, "order") +
              " / " +
              formatQuantity(locale, Number(item.amount), "cny"),
          }))}
        />
        <div className="grid grid-cols-2 gap-4">
          {[
            [
              t("overview.validOrders"),
              formatQuantity(locale, stats.paidCount, "order"),
              t("overview.validNote"),
            ],
            [t("overview.avg"), "¥" + stats.averagePaid, t("overview.avgNote")],
            [
              t("overview.buyers"),
              formatQuantity(locale, stats.buyers, "person"),
              t("overview.buyersNote"),
            ],
            [
              t("overview.repeat"),
              formatQuantity(locale, stats.repeatBuyers, "person"),
              t("overview.repeatNote"),
            ],
          ].map(([label, value, note]) => (
            <article
              key={label}
              className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
            >
              <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
              <p className="mt-3 text-xl font-semibold tabular-nums">{value}</p>
              <p className="mt-2 text-xs text-neutral-500">{note}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
async function Ranking({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle: string;
  rows: { key: number; label: string; value: number; detail: string }[];
}) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  return (
    <HorizontalBarChart
      locale={locale}
      title={title}
      subtitle={subtitle}
      ranked
      emptyMessage={t("overview.noPaid")}
      data={rows}
    />
  );
}
