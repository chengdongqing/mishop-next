"use client";
import { useState, useCallback } from "react";
import { useLocale } from "next-intl";
import Link from "next/link";
import { useAdminT } from "@/i18n/admin/client";
import { formatQuantity, formatExactCny } from "@/i18n/admin/quantity";
import { Radio } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import { LineChart } from "@/components/ui/charts";
import {
  reportSelection,
  overviewHref,
  type OverviewSelection,
} from "@/modules/admin/overview-contract";
import ProductThumbnail from "../products/thumbnail";
import { Metric, ChartLoading, PeriodToolbar, useLivePanel } from "./dashboard-panels";
import { loadProducts, loadProductSales, loadProductSearchTrend } from "./overview-actions";
type Inventory = Awaited<ReturnType<typeof loadProducts>>;
type Sales = Awaited<ReturnType<typeof loadProductSales>>;
type Mode = "units" | "amount";
type Access = { canOpen: boolean };
const panel = "min-w-0 rounded-xl border border-neutral-200 bg-white p-5";
const heading = "text-lg font-semibold";
const note = "mt-1 text-xs text-neutral-500";
const grid = "grid grid-cols-1 gap-4 sm:grid-cols-3";
function Toggle({ value, set, label }: { value: Mode; set: (m: Mode) => void; label: string }) {
  const t = useAdminT();
  return (
    <SegmentedControl
      as={Radio.Group}
      aria-label={label}
      optionType="button"
      buttonStyle="solid"
      value={value}
      options={[
        { value: "units", label: t("overview.sold") },
        { value: "amount", label: t("productStats.revenue") },
      ]}
      onChange={(event) => set(event.target.value)}
    />
  );
}
export function LiveProducts({
  canOpen,
  canReadSearch,
  selection,
  today,
}: Access & { canReadSearch?: boolean; selection: OverviewSelection; today: string }) {
  const stats = useLivePanel(loadProducts),
    t = useAdminT(),
    locale = useLocale();
  const cards = [
    ["total", "overview.allProducts", "all"],
    ["published", "overview.published", "published"],
    ["available", "overview.sellable", "available"],
    ["outOfStock", "overview.stockOut", "out-of-stock"],
    ["sku", "productStats.skuTotal", "all"],
    ["stock", "productStats.inventory", "available"],
  ] as const;
  return (
    <section className="space-y-5" aria-label={t("overview.products")}>
      <h2 className={heading}>{t("productStats.snapshot")}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6" aria-busy={!stats}>
        {cards.map(([k, label, filter]) => (
          <Metric
            key={k}
            title={t(label)}
            href={
              canOpen
                ? "/admin/products" + (filter === "all" ? "" : "?filter=" + filter)
                : undefined
            }
            value={
              stats
                ? k === "sku" || k === "stock"
                  ? formatQuantity(locale, stats[k], k === "sku" ? "sku" : "item")
                  : stats[k].toLocaleString(locale) + " SPU"
                : undefined
            }
          />
        ))}
      </div>
      <PeriodToolbar view="products" today={today} selection={selection} />
      <Performance
        key={overviewHref("products", selection)}
        selection={reportSelection(selection)}
        inventory={stats}
        canOpen={canOpen}
      />
      {canReadSearch && (
        <SearchTrend
          key={"search:" + overviewHref("products", selection)}
          selection={reportSelection(selection)}
        />
      )}
    </section>
  );
}
function Performance({
  selection,
  inventory,
  canOpen,
}: Access & { selection: OverviewSelection; inventory?: Inventory }) {
  const loader = useCallback(() => loadProductSales(selection), [selection]);
  const sales = useLivePanel(loader),
    locale = useLocale(),
    t = useAdminT();
  const [rank, setRank] = useState<Mode>("units");
  const money = (v: string) => formatExactCny(locale, v),
    qty = (v: number) => formatQuantity(locale, v, "item");
  const ranking = t("productStats.ranking"),
    title = t("productStats.trend");
  return (
    <>
      <p className={note}>{t("productStats.productNote")}</p>
      <div className={grid} aria-busy={!sales}>
        <Metric title={t("overview.sold")} value={sales && qty(sales.units)} />
        <Metric title={t("productStats.revenue")} accent value={sales && money(sales.amount)} />
        <Metric
          title={t("productStats.soldProducts")}
          value={sales && sales.count.toLocaleString(locale) + " SPU"}
        />
      </div>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {!sales ? (
          <ChartLoading title={ranking} rows={5} />
        ) : (
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={heading}>{ranking}</h3>
              <Toggle label={ranking} value={rank} set={setRank} />
            </div>
            <ol className="mt-4 divide-y divide-neutral-100">
              {sales.top[rank].map((p, i) => (
                <li key={p.id} className="flex items-center gap-2 py-2 text-sm tabular-nums">
                  <span className="w-5 shrink-0 font-semibold text-[var(--action-text)]">
                    {i + 1}
                  </span>
                  <ProductThumbnail src={p.picture} />
                  <div className="min-w-0 flex-1 wrap-anywhere">
                    {canOpen && Number(p.current) > 0 ? (
                      <Link href={"/admin/products/" + p.id} className="hover:underline">
                        {p.name}
                      </Link>
                    ) : (
                      p.name
                    )}
                  </div>
                  <div className="flex max-w-[42%] flex-col flex-wrap justify-end gap-x-4 text-end wrap-anywhere sm:flex-row">
                    <span className={rank === "units" ? "font-semibold" : ""}>{qty(p.units)}</span>
                    <span className={rank === "amount" ? "font-semibold" : ""}>
                      {money(p.amount)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
            {!sales.top[rank].length && <p className={note}>{t("chart.empty")}</p>}
          </section>
        )}
        {!sales ? <ChartLoading title={title} /> : <SalesTrend sales={sales} />}
      </div>
      {inventory ? (
        <Tasks stats={inventory} canOpen={canOpen} />
      ) : (
        <ChartLoading title={t("overview.actionProducts")} rows={4} />
      )}
      {inventory && sales ? (
        <Categories stats={inventory} sales={sales} />
      ) : (
        <ChartLoading title={t("productStats.category")} rows={4} />
      )}
    </>
  );
}
function Tasks({ stats, canOpen }: Access & { stats: Inventory }) {
  const t = useAdminT(),
    locale = useLocale();
  const tasks = [
    ["outOfStock", "overview.stockOut", "out-of-stock"],
    ["low", "productStats.low", "available&sort=stock&dir=asc"],
    ["missing", "overview.missingVariants", "missing"],
    ["unpublished", "overview.unpublished", "unpublished"],
  ] as const;
  return (
    <section>
      <h2 className={heading}>{t("overview.actionProducts")}</h2>
      <p className={note}>{t("productStats.tasksNote", { n: stats.lowThreshold })}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {tasks.map(([k, label, filter]) => (
          <div key={k} className={panel}>
            <h3 className="flex flex-wrap justify-between gap-2 font-medium">
              {t(label)}
              <span className={stats[k] && k === "outOfStock" ? "text-red-600" : ""}>
                {stats[k].toLocaleString(locale)} SPU
              </span>
            </h3>
            <ul className="my-3 space-y-2 text-sm">
              {stats.previews
                .filter((p) => p.issue === k)
                .map((p) => (
                  <li className="flex gap-2" key={p.id}>
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {canOpen ? (
                        <Link className="hover:underline" href={"/admin/products/" + p.id}>
                          {p.name}
                        </Link>
                      ) : (
                        p.name
                      )}
                    </span>
                    {k === "low" && formatQuantity(locale, p.stock, "item")}
                  </li>
                ))}
            </ul>
            {canOpen && (
              <Link
                className="text-sm text-[var(--action-text)]"
                href={"/admin/products?filter=" + filter}
              >
                {t("overview.productsLink")}
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
function Categories({ stats, sales }: { stats: Inventory; sales: Sales }) {
  const locale = useLocale(),
    t = useAdminT();
  const headers = {
    name: t("productStats.categoryName"),
    total: t("overview.allProducts"),
    available: t("overview.sellable"),
    units: t("overview.sold"),
    amount: t("productStats.revenue"),
  };
  type Key = keyof typeof headers;
  const [sort, setSort] = useState<{ key: Key; asc: boolean }>({ key: "units", asc: false });
  const map = new Map(sales.categories.map((r) => [r.id, r]));
  const rows = stats.categories.map((c) => ({
    ...c,
    units: map.get(c.id)?.units ?? 0,
    amount: map.get(c.id)?.amount ?? "0",
  }));
  const unknown = map.get(null);
  if (unknown)
    rows.push({
      id: -1,
      name: t("productStats.unknown"),
      total: 0,
      available: 0,
      units: unknown.units,
      amount: unknown.amount,
    });
  const k = sort.key;
  rows.sort(
    (a, b) =>
      (sort.asc ? 1 : -1) *
      (k === "name" ? a.name.localeCompare(b.name, locale) : Number(a[k]) - Number(b[k])),
  );
  return (
    <section className={panel}>
      <h2 className={heading}>{t("productStats.category")}</h2>
      <p className={note}>{t("productStats.categoryDesc")}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-start text-sm tabular-nums">
          <thead>
            <tr>
              {(Object.keys(headers) as Key[]).map((key) => (
                <th
                  className="whitespace-nowrap p-2 text-start"
                  key={key}
                  aria-sort={k === key ? (sort.asc ? "ascending" : "descending") : "none"}
                >
                  <button
                    type="button"
                    onClick={() => setSort({ key, asc: key === k ? !sort.asc : key === "name" })}
                  >
                    {headers[key]} {key === k ? (sort.asc ? "↑" : "↓") : "↕"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-neutral-100">
                <td className="p-2">{r.name}</td>
                <td className="p-2">{r.total}</td>
                <td className="p-2">{r.available}</td>
                <td className="p-2">{formatQuantity(locale, r.units, "item")}</td>
                <td className="p-2">{formatExactCny(locale, r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>{t("chart.empty")}</p>}
    </section>
  );
}

export function SalesTrend({
  sales,
}: {
  sales: Pick<Sales, "trend" | "comparison" | "amount" | "units">;
}) {
  const [trend, setTrend] = useState<Mode>("units");
  const locale = useLocale(),
    t = useAdminT(),
    title = t("productStats.trend");
  const money = (v: string) => formatExactCny(locale, v),
    qty = (v: number) => formatQuantity(locale, v, "item");
  return (
    <div className="flex min-w-0 flex-col items-start gap-4 [&>section]:w-full">
      <Toggle label={title} value={trend} set={setTrend} />
      <LineChart
        calendarAxis
        comparison={sales.comparison?.map((row) => (row ? Number(row[trend]) : null))}
        subtitle={sales.comparison ? undefined : t("overview.noHistory")}
        title={title}
        locale={locale}
        unit={trend === "amount" ? "cny" : "item"}
        totalLabel={trend === "amount" ? money(sales.amount) : qty(sales.units)}
        data={sales.trend.map((p) => ({
          key: p.key,
          label: p.key,
          axisLabel: p.key.length === 10 ? p.key.slice(5) : p.key,
          value: Number(p[trend]),
          valueLabel: trend === "amount" ? money(p.amount) : qty(p.units),
        }))}
      />
    </div>
  );
}

function SearchTrend({ selection }: { selection: OverviewSelection }) {
  const loader = useCallback(() => loadProductSearchTrend(selection), [selection]);
  const trend = useLivePanel(loader),
    t = useAdminT(),
    locale = useLocale();
  const title = t("productStats.searchTrend");
  if (!trend) return <ChartLoading title={title} />;
  return (
    <LineChart
      calendarAxis
      title={title}
      subtitle={t("productStats.searchTrendNote")}
      totalLabel={trend.points.length ? undefined : t("chart.empty")}
      locale={locale}
      unit="event"
      data={trend.points.map((row) => ({
        ...row,
        label: row.key,
        axisLabel: row.key.length === 10 ? row.key.slice(5) : row.key,
      }))}
    />
  );
}
