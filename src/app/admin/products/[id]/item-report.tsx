"use client";
import { Activity, useEffect, useState, useRef, useCallback } from "react";
import { useLocale } from "next-intl";
import { Button } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import { formatExactCny, formatQuantity } from "@/i18n/admin/quantity";
import { ChartCard } from "@/components/ui/charts";
import type { OverviewSelection } from "@/modules/admin/overview-contract";
import { Metric, PeriodToolbar, ChartLoading } from "../../(overview)/dashboard-panels";
import { SalesTrend } from "../../(overview)/product-panels";
import { loadItemReport } from "../../(overview)/overview-actions";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

type Report = Awaited<ReturnType<typeof loadItemReport>>;
export default function ItemReport({ id }: { id: number }) {
  const locale = useLocale(),
    t = useAdminT();
  const [data, setData] = useState<Report>(),
    [failed, setFailed] = useState(false),
    [busy, setBusy] = useState(false);
  const current = useRef<OverviewSelection | undefined>(undefined);
  const pending = useRef(false);
  const loaded = useRef(0);
  const [changing, setChanging] = useState<OverviewSelection>();
  const load = useCallback(
    async (next?: OverviewSelection, manual = false) => {
      if (pending.current) return;
      pending.current = true;
      if (manual) setChanging(next);
      setBusy(true);
      setFailed(false);
      try {
        const result = await loadItemReport(id, next);
        current.current = result?.selection;
        loaded.current = Date.now();
        setData(result);
      } catch {
        setFailed(true);
        setData(undefined);
        loaded.current = 0;
      } finally {
        pending.current = false;
        setBusy(false);
        setChanging(undefined);
      }
    },
    [id],
  );
  const refresh = useCallback(() => load(current.current), [load]);
  useEffect(() => {
    if (Date.now() - loaded.current >= 15000) void refresh();
  }, [refresh]);
  useRealtimeInvalidation("overview", refresh, {
    initial: false,
    fallbackMs: 15000,
    connectedMs: 60000,
  });
  if (failed)
    return (
      <Button htmlType="button" onClick={() => void refresh()}>
        {t("itemStats.retry")}
      </Button>
    );
  if (data === null) return <p role="status">{t("itemStats.restricted")}</p>;
  const sales = changing ? undefined : data;
  const grid = "grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4";
  const qty = (n: number) => formatQuantity(locale, n, "item");
  return (
    <div className="space-y-5" aria-busy={!data || busy}>
      <div
        className={data && data.behavior === undefined ? "grid min-w-0 grid-cols-3 gap-3" : grid}
      >
        <Metric
          title={t("productStats.skuTotal")}
          value={data && data.stock.variants.toLocaleString(locale) + " SKU"}
        />
        <Metric title={t("itemStats.stock")} value={data && qty(data.stock.units)} />
        <Metric
          title={t("itemStats.empty")}
          value={data && data.stock.empty.toLocaleString(locale) + " SKU"}
        />
        {(!data || data.behavior !== undefined) && (
          <Metric
            title={t("itemStats.views")}
            value={
              sales?.behavior === null
                ? "—"
                : sales?.behavior
                  ? formatQuantity(locale, sales.behavior.views, "view")
                  : undefined
            }
          />
        )}
      </div>
      {data?.behavior !== undefined && (
        <p className="text-xs text-neutral-500">
          {sales?.behavior === null
            ? t("ops.expired")
            : t("itemStats.coverage") + " " + t("ops.coverage")}
        </p>
      )}

      <div
        inert={!!changing}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            event.target instanceof HTMLInputElement &&
            event.target.type === "text"
          )
            event.preventDefault();
        }}
      >
        {data ? (
          <PeriodToolbar
            selection={changing ?? data.selection}
            today={data.today}
            view="products"
            onSelect={(next) => load(next, true)}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3" aria-hidden="true">
            <h2 className="text-lg font-semibold">{t("productStats.performance")}</h2>
            <div className="h-16 w-full max-w-md animate-pulse rounded-xl bg-[var(--admin-hover)] motion-reduce:animate-none" />
          </div>
        )}
      </div>
      <p className="text-xs text-neutral-500">{t("productStats.productNote")}</p>
      <div className={grid}>
        <Metric title={t("overview.sold")} value={sales && qty(sales.units)} />
        <Metric
          title={t("productStats.revenue")}
          value={sales && formatExactCny(locale, sales.amount)}
        />
        <Metric
          title={t("ops.paidOrders")}
          value={sales && formatQuantity(locale, sales.orders, "order")}
        />
        {data?.buyers !== null && (
          <Metric
            title={t("itemStats.buyers")}
            value={
              sales?.buyers != null ? formatQuantity(locale, sales.buyers, "person") : undefined
            }
          />
        )}
      </div>
      <div className="grid min-w-0 gap-5">
        {!sales && (
          <>
            <div className="flex flex-col gap-4 [&>section>div:last-child]:min-h-[184px]">
              <div
                aria-hidden="true"
                className="h-8 w-44 animate-pulse rounded-full bg-[var(--admin-hover)] motion-reduce:animate-none"
              />
              <ChartLoading title={t("productStats.trend")} />
            </div>
            <ChartLoading rows={Math.min(data?.skus.length || 4, 6)} title={t("itemStats.rank")} />
          </>
        )}
        {data && (
          <Activity mode={changing ? "hidden" : "visible"}>
            <SalesTrend sales={data} />
            <ChartCard title={t("itemStats.rank")}>
              {data.skus.length ? (
                <div className="mt-4 max-h-96 overflow-auto" tabIndex={0}>
                  <table className="w-full min-w-[560px] table-fixed text-start text-sm tabular-nums">
                    <thead className="sticky top-0 bg-[var(--admin-surface)]">
                      <tr>
                        <th className="w-[30%] py-2 text-start">SKU</th>
                        <th className="text-end wrap-anywhere">{t("itemStats.onHand")}</th>
                        {data.buyers !== null && (
                          <th className="text-end wrap-anywhere">{t("itemStats.buyers")}</th>
                        )}
                        <th className="text-end wrap-anywhere">{t("itemStats.sales")}</th>
                        <th className="text-end wrap-anywhere">{t("itemStats.amount")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.skus.map((row) => (
                        <tr key={row.id} className="border-t border-[var(--admin-border)]">
                          <th scope="row" className="py-3 text-start font-medium wrap-anywhere">
                            {row.name}
                            <span className="block text-xs font-normal text-[var(--admin-muted)]">
                              {row.attributes} #{row.id}{" "}
                              {row.stock === null && t("itemStats.archived")}
                            </span>
                          </th>
                          <td className="text-end wrap-anywhere">
                            {row.stock === null ? "—" : qty(row.stock)}
                          </td>
                          {row.buyers !== null && (
                            <td className="text-end wrap-anywhere">
                              {formatQuantity(locale, row.buyers, "person")}
                            </td>
                          )}
                          <td className="text-end wrap-anywhere">{qty(row.units)}</td>
                          <td className="text-end wrap-anywhere">
                            {formatExactCny(locale, row.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-12 text-center text-sm">{t("chart.empty")}</p>
              )}
            </ChartCard>
          </Activity>
        )}
      </div>
    </div>
  );
}
