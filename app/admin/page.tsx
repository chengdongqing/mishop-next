import Link from "next/link";
import { redirect, forbidden } from "next/navigation";
import {
  ColumnChart,
  DonutChart,
  HorizontalBarChart,
  LineChart,
  StackedChart,
} from "@/components/ui/charts";
import Decimal from "decimal.js";
import BehaviorPanel from "./behavior-panel";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { readOverview, readOrderOverview, type SalesPeriod } from "@/modules/admin/overview";
import { CubeIcon, CheckCircleIcon, ArchiveBoxXMarkIcon } from "@heroicons/react/24/outline";

export const metadata = { title: "运营总览 · 商城管理", robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; period?: string | string[] }>;
}) {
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
      <div className="relative flex items-end justify-between overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-white via-white to-orange-50 px-6 py-6">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
            商城运营 / 工作台
          </p>
          <h1 id="overview-title" className="text-3xl font-semibold tracking-tight">
            运营总览
          </h1>
          <p className="mt-2 text-neutral-600">商品与交易概览，按模块切换查看真实业务数据。</p>
        </div>
      </div>
      <nav
        aria-label="统计面板"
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
          订单统计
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
          商品统计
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
            行为分析
          </Link>
        )}
      </nav>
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
function ProductOverview({ stats }: { stats: Overview }) {
  const metrics = [
    {
      label: "全部商品",
      value: stats.total,
      note: "含已上架与已下架",
      Icon: CubeIcon,
      color: "bg-neutral-100 text-neutral-700",
    },
    {
      label: "已上架",
      value: stats.published,
      note: "当前商城可展示",
      Icon: CheckCircleIcon,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "当前可售商品",
      value: Math.max(0, stats.published - stats.missing - stats.outOfStock),
      note: "已上架且至少一个规格有货",
      Icon: CubeIcon,
      color: "bg-green-50 text-green-700",
    },
    {
      label: "已上架缺货",
      value: stats.outOfStock,
      note: "已有规格但总库存为零",
      Icon: ArchiveBoxXMarkIcon,
      color: "bg-amber-50 text-amber-800",
    },
  ];
  const ratio = stats.total ? Math.round((stats.published * 100) / stats.total) : 0;
  return (
    <section aria-label="商品统计" className="space-y-6">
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
          title="商品规格数量排行"
          subtitle="每款 SPU 所包含的 SKU 数量 · Top 5"
          data={stats.skuRanking.map((row) => ({
            key: row.id,
            label: row.name,
            value: row.quantity,
            color: "#6366f1",
            detail: row.quantity + " 个 SKU",
          }))}
        />
        <DistributionChart
          id="price-distribution"
          title="可售商品价格带"
          subtitle="仅统计上架且有货商品，按最低有货 SKU 价格"
          labels={["¥0–99", "¥100–499", "¥500–1,999", "¥2,000+"]}
          values={stats.priceBands}
          palette={["#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"]}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">待处理事项</h2>
          <p className="mt-1 text-sm text-neutral-500">来自当前商品与库存数据</p>
          <div className="mt-5 divide-y divide-neutral-200">
            <div className="flex items-center justify-between gap-4 py-4">
              <div>
                <h3 className="font-medium">核对缺货商品</h3>
                <p className="mt-1 text-xs text-neutral-500">已上架并已有规格的零库存商品</p>
              </div>
              <Link
                href="/admin/products?filter=out-of-stock"
                className="whitespace-nowrap font-medium text-[var(--action-text)] hover:underline"
              >
                {stats.outOfStock} 件 →
              </Link>
            </div>
          </div>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="text-lg font-semibold">商品发布状态</h2>
          <p className="mt-1 text-sm text-neutral-500">上架商品占全部商品比例</p>
          <p className="mt-5 text-3xl font-semibold tabular-nums">{ratio}%</p>
          <div
            role="progressbar"
            aria-label="已上架比例"
            aria-valuenow={ratio}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100"
          >
            <div className="h-full rounded-full bg-[#ff6700]" style={{ width: ratio + "%" }} />
          </div>
          <div className="mt-4 flex justify-between text-sm text-neutral-600">
            <span>已上架 {stats.published}</span>
            <span>已下架 {stats.total - stats.published}</span>
          </div>
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <div className="flex justify-between text-sm">
              <span>上架商品规格覆盖率</span>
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
            {stats.canPublish ? "当前账号具有上下架权限。" : "当前账号仅可查看商品发布状态。"}
          </p>
        </section>
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-semibold">快捷入口</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/admin/products"
            className="rounded-lg border border-neutral-200 px-4 py-3 font-medium hover:bg-neutral-50"
          >
            商品管理 →
          </Link>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-neutral-200 px-4 py-3 font-medium hover:bg-neutral-50"
          >
            查看前台商城 →
          </Link>
        </div>
      </section>
    </section>
  );
}

type Overview = Awaited<ReturnType<typeof readOverview>>;
type OrdersOverview = Awaited<ReturnType<typeof readOrderOverview>>;

function AvailabilityChart({ stats }: { stats: Overview }) {
  const ready = Math.max(0, stats.published - stats.missing - stats.outOfStock);
  return (
    <DonutChart
      title="商品可售结构"
      subtitle="按规格、库存与发布状态划分"
      centerLabel="可售比例"
      centerValue={(stats.total ? Math.round((ready / stats.total) * 100) : 0) + "%"}
      footer="可售商品需同时满足已上架、具备 SKU 且总库存大于零。"
      data={[
        { key: "ready", label: "可售商品", value: ready, color: "#10b981" },
        { key: "missing", label: "待补规格", value: stats.missing, color: "#ff6700" },
        { key: "stock", label: "零库存", value: stats.outOfStock, color: "#fbbf24" },
        {
          key: "unpublished",
          label: "未上架",
          value: stats.total - stats.published,
          color: "#d4d4d4",
        },
      ]}
    />
  );
}
function CategoryChart({ categories }: { categories: Overview["categories"] }) {
  return (
    <HorizontalBarChart
      title="商品分类分布"
      subtitle="商品数量最多的 8 个分类"
      portionLabel="橙色 · 已上架"
      data={categories.map((category) => ({
        key: category.id ?? "unknown",
        label: category.name,
        value: category.total,
        portion: category.published,
        color: "#ff6700",
        detail: "已上架 " + category.published + " 件",
      }))}
    />
  );
}
function DistributionChart({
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
  return (
    <ColumnChart
      title={title}
      subtitle={subtitle}
      data={labels.map((label, i) => ({ key: label, label, value: values[i], color: palette[i] }))}
    />
  );
}
const periodLabels: Record<SalesPeriod, string> = { day: "今日", month: "本月", year: "今年" };
function comparison(value: number | string, previous: number | string, hasHistory: boolean) {
  if (!hasHistory) return "去年同期暂无数据";
  const base = new Decimal(previous);
  if (base.isZero()) return "去年同期无可比基数";
  const delta = new Decimal(value).minus(base).div(base).times(100);
  return "同比 " + (delta.gt(0) ? "+" : "") + delta.toFixed(1) + "%";
}
function SalesSummary({ stats }: { stats: OrdersOverview }) {
  const label = periodLabels[stats.period];
  const kpis = [
    {
      label: "成交额",
      value: "¥" + new Decimal(stats.today.amount).toFixed(2),
      note: "今日有效付款订单应付金额",
    },
    { label: "成交订单", value: stats.today.orders + " 笔", note: "今日已付款且未取消" },
    { label: "商品销量", value: stats.today.units + " 件", note: "今日有效付款商品件数" },
  ];
  const compare = [
    {
      label: label + "成交额",
      value: "¥" + new Decimal(stats.current.amount).toFixed(2),
      previous: "¥" + new Decimal(stats.previous.amount).toFixed(2),
      change: comparison(stats.current.amount, stats.previous.amount, stats.previous.orders > 0),
    },
    {
      label: label + "成交订单",
      value: stats.current.orders + " 笔",
      previous: stats.previous.orders + " 笔",
      change: comparison(stats.current.orders, stats.previous.orders, stats.previous.orders > 0),
    },
    {
      label: label + "商品销量",
      value: stats.current.units + " 件",
      previous: stats.previous.units + " 件",
      change: comparison(stats.current.units, stats.previous.units, stats.previous.orders > 0),
    },
  ];
  return (
    <section aria-label="核心销售指标" className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">今日核心指标</h2>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800">
          实时汇总
        </span>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {kpis.map((item, index) => (
          <article
            key={item.label}
            className={
              "rounded-2xl border p-5 shadow-sm " +
              (index === 0
                ? "border-orange-200 bg-gradient-to-br from-orange-50 to-white"
                : "border-neutral-200 bg-white")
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
        <h3 className="px-2 font-semibold">销售表现与同比</h3>
        <nav aria-label="销售统计时间范围" className="flex gap-1 rounded-lg bg-neutral-100 p-1">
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
        </nav>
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
              <p className="mt-1 text-[11px] text-neutral-500">去年同期 {item.previous}</p>
            )}
          </article>
        ))}
      </div>
      <p className="text-xs text-neutral-500">
        按付款时间及数据库日期统计，已取消订单排除；同比采用去年相同起止时间。
      </p>
    </section>
  );
}
function OrderOverview({ stats }: { stats: OrdersOverview }) {
  const statusColors = ["#f59e0b", "#f97316", "#6366f1", "#06b6d4", "#10b981", "#a3a3a3"];
  const completed = stats.status.find((item) => item.status === "completed")?.count ?? 0;
  const pending = stats.status
    .filter((item) =>
      ["pending_packing", "pending_shipping", "pending_delivery"].includes(item.status),
    )
    .reduce((sum, item) => sum + item.count, 0);
  const payment = stats.status.find((item) => item.status === "pending_payment")?.count ?? 0;
  const m = [
    { label: "累计订单", value: stats.total, note: "包含所有订单状态", color: "text-neutral-900" },
    { label: "待付款", value: payment, note: "尚未完成付款", color: "text-amber-700" },
    { label: "履约中", value: pending, note: "配货、出库及收货", color: "text-indigo-700" },
    { label: "已完成", value: completed, note: "订单状态已完成", color: "text-emerald-700" },
  ];
  const latest = stats.trend[stats.trend.length - 1]?.count ?? 0;
  return (
    <section aria-labelledby="order-overview-title" className="space-y-4">
      <SalesSummary stats={stats} />
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-4">
        <LineChart
          title={periodLabels[stats.period] + "成交金额趋势"}
          subtitle={
            stats.period === "day"
              ? "按小时统计有效付款订单"
              : stats.period === "month"
                ? "按日统计有效付款订单"
                : "按月统计有效付款订单"
          }
          unit="元"
          data={stats.salesTrend.map((item) => ({
            key: item.key,
            label: item.label,
            value: Number(item.amount),
            detail:
              "成交 " +
              item.orders +
              " 笔 · 销量 " +
              item.units +
              " 件" +
              (stats.previous.orders > 0 ? " · 去年同期 ¥" + item.previousAmount : ""),
          }))}
          comparison={
            stats.previous.orders > 0
              ? stats.salesTrend.map((item) => Number(item.previousAmount))
              : undefined
          }
        />
        <Ranking
          title={periodLabels[stats.period] + "热销商品 TOP 5"}
          subtitle="按有效付款订单购买件数排名"
          rows={stats.bestSellers.map((item) => ({
            key: item.id,
            label: item.name,
            value: item.quantity,
            detail: "商品金额 ¥" + item.amount,
          }))}
        />
      </div>
      <div className="flex items-end justify-between">
        <div>
          <h2 id="order-overview-title" className="text-2xl font-semibold">
            订单运营
          </h2>
          <p className="mt-1 text-sm text-neutral-500">订单状态及近 7 日新增订单</p>
        </div>
        <span className="text-xs text-neutral-500">
          今日新增 <strong className="text-neutral-900 tabular-nums">{latest}</strong> 件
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
          title="近 7 日订单趋势"
          subtitle="按数据库日期统计新建订单，含后续取消"
          data={stats.trend.map((item) => ({
            key: item.date,
            label: item.date,
            axisLabel: item.date.slice(5).replace("-", "/"),
            value: item.count,
          }))}
        />
        <StackedChart
          title="订单状态分布"
          subtitle="各订单状态实时汇总"
          data={stats.status.map((item, i) => ({
            key: item.status,
            label: item.label,
            value: item.count,
            color: statusColors[i],
          }))}
          footer={
            <div className="mt-5 border-t border-neutral-100 pt-4">
              <p className="text-xs text-neutral-500">未取消且有付款记录的订单应付金额</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">¥{stats.paidAmount}</p>
            </div>
          }
        />
      </div>
      <div className="grid grid-cols-2 items-start gap-4">
        <Ranking
          title={periodLabels[stats.period] + "购买用户 TOP 5"}
          subtitle="按有效付款订单购买件数排名"
          rows={stats.customers.map((item) => ({
            key: item.id,
            label: item.name + "（#" + item.id + "）",
            value: item.quantity,
            detail: item.orders + " 笔 / ¥" + item.amount,
          }))}
        />
        <div className="grid grid-cols-2 gap-4">
          {[
            ["有效付款订单", stats.paidCount + " 件", "有付款记录且未取消"],
            ["平均订单金额", "¥" + stats.averagePaid, "有效付款订单的平均应付"],
            ["购买用户", stats.buyers + " 人", "至少有一笔有效付款订单"],
            ["复购用户", stats.repeatBuyers + " 人", "至少两笔有效付款订单"],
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
function Ranking({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle: string;
  rows: { key: number; label: string; value: number; detail: string }[];
}) {
  return (
    <HorizontalBarChart
      title={title}
      subtitle={subtitle}
      ranked
      emptyMessage="暂无有效付款订单数据"
      data={rows}
    />
  );
}
