"use client";
import { HorizontalBarChart } from "@/components/ui/charts";
import type { readBehaviorReport } from "@/modules/admin/behavior-report";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { refreshBehaviorReport } from "./behavior-actions";
import { dateLabel } from "./orders/presentation";

const labels: Record<string, string> = {
  page_view: "浏览页面",
  dwell: "可见停留",
  product_click: "点击商品",
  add_to_cart: "成功加购",
};
const pageName = (page: string | null) =>
  page === "/"
    ? "商城首页"
    : page === "/cart"
      ? "购物车"
      : page === "/orders"
        ? "订单列表"
        : page === "/cart/checkout"
          ? "结算页"
          : page === "/search"
            ? "商品搜索"
            : page === "/videos"
              ? "视频页"
              : (page ?? "—");
function time(seconds: number) {
  return seconds >= 60
    ? Math.floor(seconds / 60) + " 分 " + (seconds % 60) + " 秒"
    : seconds + " 秒";
}
export default function BehaviorPanelView({
  customer,
  initialReport,
  initialUpdatedAt,
}: {
  customer?: number;
  initialReport: Awaited<ReturnType<typeof readBehaviorReport>>;
  initialUpdatedAt: string;
}) {
  const [report, setReport] = useState(initialReport);
  const [appliedInitial, setAppliedInitial] = useState(initialReport);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(initialUpdatedAt);
  const inFlight = useRef(false);
  const requestedPage = useRef(initialReport.recentPage);
  const sequence = useRef(0);
  const animationTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const manualActive = useRef(false);
  const refresh = useCallback(
    async (page = requestedPage.current, force = false, manual = false) => {
      if ((inFlight.current && !force) || (manual && manualActive.current)) return;
      const animationStarted = manual ? Date.now() : 0;
      if (manual) {
        manualActive.current = true;
        setPending(true);
      }
      const request = ++sequence.current;
      requestedPage.current = page;
      inFlight.current = true;
      try {
        const result = await refreshBehaviorReport(customer, page);
        if (sequence.current !== request) return;
        requestedPage.current = result.recentPage;
        setReport((previous) =>
          JSON.stringify(previous) === JSON.stringify(result) ? previous : result,
        );
        setError(false);
        setLastUpdated(
          new Intl.DateTimeFormat("zh-CN", {
            timeZone: "Asia/Shanghai",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          }).format(new Date()),
        );
      } catch {
        if (sequence.current === request) setError(true);
      } finally {
        if (sequence.current === request) {
          inFlight.current = false;
        }
        if (manual) {
          const elapsed = Date.now() - animationStarted;
          const delay = Math.max(600, Math.ceil(elapsed / 600) * 600) - elapsed;
          animationTimer.current = setTimeout(() => {
            manualActive.current = false;
            setPending(false);
          }, delay);
        }
      }
    },
    [customer],
  );
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const interval = setInterval(onVisible, 10000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      clearTimeout(animationTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);
  // A top-level router.refresh supplies new server data without remounting this panel.
  // Keep the currently selected page while allowing a fresh page-one snapshot immediately.
  if (appliedInitial !== initialReport) {
    setAppliedInitial(initialReport);
    if (report.recentPage === 1) {
      setReport(initialReport);
      setLastUpdated(initialUpdatedAt);
      setError(false);
    } else setReport({ ...initialReport, recent: report.recent, recentPage: report.recentPage });
  }
  const previousServer = useRef(initialReport);
  useEffect(() => {
    if (previousServer.current === initialReport) return;
    previousServer.current = initialReport;
    if (requestedPage.current > 1) void refresh(requestedPage.current, true);
  }, [initialReport, refresh]);
  const stats = report.summary;
  return (
    <section className="space-y-4" aria-label="行为分析">
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-semibold">{customer ? "客户行为记录" : "商城行为分析"}</h2>
          <div className="flex items-center gap-3">
            <span
              className="w-[132px] shrink-0 text-right text-xs tabular-nums text-neutral-500 whitespace-nowrap"
              aria-live="polite"
              title="每 10 秒自动更新"
            >
              {error ? "刷新失败，可重试" : "更新于 " + lastUpdated}
            </span>
            {!customer && (
              <Button
                type="button"
                outlined
                gray
                size="small"
                aria-busy={pending}
                aria-disabled={pending}
                className="w-[106px] shrink-0 gap-1.5 rounded-md px-2"
                onClick={() => {
                  if (!pending) void refresh(requestedPage.current, true, true);
                }}
              >
                <ArrowPathIcon
                  className={
                    "size-4 shrink-0 " +
                    (pending
                      ? "animate-spin [animation-duration:600ms] motion-reduce:animate-none"
                      : "")
                  }
                  aria-hidden="true"
                />
                刷新数据
              </Button>
            )}
          </div>
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          最近 {report.days} 天 · 仅统计已自愿开启分析的登录客户；停留为页面可见时长估计。
        </p>
        <div className="mt-4 grid grid-cols-4 gap-3">
          {[
            ["浏览次数", Number(stats.views)],
            ["商品点击", Number(stats.clicks)],
            ["可见停留", time(Number(stats.dwell))],
            ["成功加购", Number(stats.adds)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-neutral-50 p-4">
              <p className="text-xs text-neutral-500">{label}</p>
              <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <HorizontalBarChart
          title="页面停留排行"
          subtitle="按累计可见秒数排序"
          unit="秒"
          ranked
          data={report.pages.map((row) => ({
            key: row.page ?? "",
            label: pageName(row.page),
            value: Number(row.duration),
            detail: Number(row.views) + " 次浏览",
          }))}
        />
        <HorizontalBarChart
          title={customer ? "近90天事件分布" : "各购买阶段覆盖客户"}
          subtitle={customer ? "真实记录次数" : "各阶段独立去重，不代表同一会话的连续转化"}
          unit={customer ? "次" : "人"}
          data={
            Number(stats.views) || Number(stats.adds)
              ? customer
                ? [
                    { key: "view", label: "浏览", value: Number(stats.views) },
                    { key: "click", label: "商品点击", value: Number(stats.clicks) },
                    { key: "add", label: "成功加购", value: Number(stats.adds) },
                  ]
                : [
                    { key: "visit", label: "访问商城", value: Number(stats.visits) },
                    { key: "product", label: "查看商品", value: Number(stats.viewedProduct) },
                    { key: "add", label: "成功加购", value: Number(stats.addedUsers) },
                    { key: "checkout", label: "进入结算", value: Number(stats.checkout) },
                  ]
              : []
          }
        />
      </div>
      {customer && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h3 className="mb-4 font-semibold">最近行为明细</h3>
          {report.recent.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-neutral-50 text-neutral-600">
                  <tr>
                    <th className="p-3">发生时间</th>
                    <th>事件</th>
                    <th>页面 / 商品</th>
                    <th>详情</th>
                  </tr>
                </thead>
                <tbody>
                  {report.recent.map((event) => (
                    <tr key={event.id} className="border-t border-neutral-100">
                      <td className="p-3">{dateLabel(event.time)}</td>
                      <td>{labels[event.type] ?? event.type}</td>
                      <td className="break-all max-w-64">
                        {event.product ??
                          (event.skuId ? "SKU #" + event.skuId : pageName(event.page))}
                      </td>
                      <td>
                        {event.duration
                          ? time(event.duration)
                          : event.quantity
                            ? event.quantity + " 件 · " + (event.sku ?? "")
                            : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-neutral-500">
              暂无行为记录。客户未开启分析或尚未产生行为。
            </p>
          )}
          {report.recentTotal > 0 && (
            <div className="mt-4 flex justify-end border-t border-neutral-200 pt-4">
              <Pagination
                current={report.recentPage}
                totalSize={report.recentTotal}
                pageSize={report.recentPageSize}
                compact
                showTotal
                onChange={(page) => void refresh(page, true)}
              />
            </div>
          )}
        </section>
      )}
    </section>
  );
}
