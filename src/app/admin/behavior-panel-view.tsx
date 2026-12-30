"use client";
import { formatQuantity } from "@/i18n/admin/quantity";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import { LineChart, HorizontalBarChart } from "@/components/ui/charts";
import type { readBehaviorReport } from "@/modules/admin/behavior-report";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { refreshBehaviorReport } from "./behavior-actions";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
import type { OverviewSelection } from "@/modules/admin/overview-contract";
import { dateLabel } from "./orders/presentation";

export default function BehaviorPanelView({
  customer,
  selection,
  initialReport,
  initialUpdatedAt,
}: {
  customer?: number;
  selection?: OverviewSelection;
  initialReport: Awaited<ReturnType<typeof readBehaviorReport>>;
  initialUpdatedAt: string;
}) {
  const t = useAdminT(),
    locale = useLocale();
  const labels: Record<string, string> = {
    page_view: t("behavior.pageView"),
    dwell: t("behavior.dwell"),
    product_click: t("behavior.productClick"),
    search_result_click: t("behavior.searchResultClick"),
    search: t("behavior.search"),
    add_to_cart: t("behavior.add"),
  };
  const pageName = (page: string | null) =>
    page === "/"
      ? t("behavior.home")
      : page === "/cart"
        ? t("behavior.cart")
        : page === "/orders"
          ? t("behavior.orders")
          : page === "/cart/checkout"
            ? t("behavior.checkout")
            : page === "/search"
              ? t("behavior.search")
              : page === "/videos"
                ? t("behavior.video")
                : (page ?? "—");
  function time(seconds: number) {
    return seconds >= 60
      ? formatQuantity(locale, Math.floor(seconds / 60), "minute") +
          " " +
          formatQuantity(locale, seconds % 60, "second")
      : formatQuantity(locale, seconds, "second");
  }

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
        const result = await refreshBehaviorReport(customer, page, selection);
        if (sequence.current !== request) return;
        requestedPage.current = result.recentPage;
        setReport((previous) =>
          JSON.stringify(previous) === JSON.stringify(result) ? previous : result,
        );
        setError(false);
        setLastUpdated(
          new Intl.DateTimeFormat(locale, {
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
    [customer, locale, selection],
  );
  useRealtimeInvalidation("overview", () => refresh(), {
    enabled: !!selection,
    initial: false,
    fallbackMs: 10000,
    connectedMs: 60000,
  });
  useEffect(() => {
    if (selection) return;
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
  }, [refresh, selection]);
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
  const expired = !customer && !!selection && report.trend.length === 0;
  return (
    <section className="space-y-4" aria-label={t("overview.behavior")}>
      <div className={customer ? "rounded-xl border border-neutral-200 bg-white p-5" : "space-y-3"}>
        <BehaviorSummaryHeader customer={!!customer} days={report.days} selected={!!selection}>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="w-[132px] shrink-0 text-end text-xs tabular-nums text-neutral-500 whitespace-nowrap"
              aria-live="polite"
              title={t("behavior.auto")}
            >
              {error ? t("behavior.refreshFail") : t("behavior.updated") + lastUpdated}
            </span>
            {!customer && (
              <Button
                type="button"
                outlined
                gray
                size="small"
                aria-busy={pending}
                aria-disabled={pending}
                className="min-w-[106px] shrink-0 whitespace-nowrap gap-1.5 rounded-md px-2"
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
                {t("behavior.manual")}
              </Button>
            )}
          </div>
        </BehaviorSummaryHeader>
        {customer ? (
          <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              [t("behavior.views"), Number(stats.views)],
              [t("behavior.clicks"), Number(stats.clicks)],
              [t("behavior.dwell"), time(Number(stats.dwell))],
              [t("behavior.add"), Number(stats.adds)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-neutral-50 p-4">
                <p className="text-xs text-neutral-500">{label}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        ) : expired ? (
          <p role="status" className="text-sm text-[var(--admin-muted)]">
            {t("ops.expired")}
          </p>
        ) : (
          <BehaviorMetrics summary={stats} />
        )}
      </div>
      {!customer && !expired && (
        <>
          <LineChart
            calendarAxis
            title={t("ops.traffic")}
            subtitle={t("ops.trafficNote")}
            unit="view"
            locale={locale}
            data={report.trend.map((row) => ({
              ...row,
              label: row.key,
              axisLabel: row.key.length === 10 ? row.key.slice(5) : row.key,
            }))}
          />
          <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <HorizontalBarChart
              title={t("ops.hot")}
              locale={locale}
              ranked
              unit="view"
              data={report.pages.map((row) => ({
                key: row.page ?? "",
                label: pageName(row.page),
                value: Number(row.views),
              }))}
            />
            <HorizontalBarChart
              title={t("ops.clicks")}
              subtitle={t("ops.clickNote")}
              locale={locale}
              ranked
              unit="event"
              data={report.clicks.map((row) => ({
                ...row,
                href: row.href ? "/" + locale + row.href : undefined,
                newTab: true,
              }))}
            />
          </div>
        </>
      )}
      {customer && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <HorizontalBarChart
            title={t("behavior.ranking")}
            subtitle={t("behavior.rankNote")}
            locale={locale}
            unit="second"
            ranked
            data={report.pages.map((row) => ({
              key: row.page ?? "",
              label: pageName(row.page),
              value: Number(row.duration),
              detail: formatQuantity(locale, Number(row.views), "view"),
            }))}
          />
          {customer && (
            <HorizontalBarChart
              title={t("behavior.events")}
              subtitle={t("behavior.actual")}
              locale={locale}
              unit="event"
              data={
                Number(stats.views) || Number(stats.adds)
                  ? [
                      { key: "view", label: t("behavior.browse"), value: Number(stats.views) },
                      { key: "click", label: t("behavior.clicks"), value: Number(stats.clicks) },
                      { key: "add", label: t("behavior.add"), value: Number(stats.adds) },
                    ]
                  : []
              }
            />
          )}
        </div>
      )}
      {customer && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h3 className="mb-4 font-semibold">{t("behavior.recent")}</h3>
          {report.recent.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-start text-xs">
                <thead className="bg-neutral-50 text-neutral-600">
                  <tr>
                    <th className="p-3">{t("behavior.occurred")}</th>
                    <th>{t("behavior.event")}</th>
                    <th>{t("behavior.pageProduct")}</th>
                    <th>{t("behavior.detail")}</th>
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
                            ? formatQuantity(locale, Number(event.quantity), "item") +
                              (event.sku ?? "")
                            : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-neutral-500">{t("behavior.empty")}</p>
          )}
          {report.recentTotal > 0 && (
            <div className="mt-4 flex justify-end border-t border-neutral-200 pt-4">
              <Pagination
                current={report.recentPage}
                total={report.recentTotal}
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

export function BehaviorSummaryHeader({
  customer = false,
  days = 7,
  selected = false,
  children,
}: {
  customer?: boolean;
  days?: number;
  selected?: boolean;
  children?: ReactNode;
}) {
  const t = useAdminT();
  return (
    <div
      data-admin-collection-toolbar={customer ? undefined : ""}
      className={
        customer
          ? "space-y-2"
          : "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4"
      }
    >
      <div>
        <h2 className="font-semibold">{customer ? t("behavior.customer") : t("behavior.store")}</h2>
        <p className="mt-2 text-xs text-neutral-500">
          {selected ? t("ops.coverage") : t("behavior.intro", { n: days })}
        </p>
      </div>
      {children ?? (
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="h-3 w-[132px] rounded-md bg-[var(--admin-hover)] motion-safe:animate-pulse"
            aria-hidden="true"
          />
          <Button
            outlined
            gray
            size="small"
            disabled
            className="min-w-[106px] shrink-0 whitespace-nowrap gap-1.5 rounded-md px-2"
          >
            <ArrowPathIcon className="size-4 shrink-0" aria-hidden="true" />
            {t("behavior.manual")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Store-stage counts are independently deduplicated, not a conversion funnel. */
export function BehaviorMetrics({
  summary,
}: {
  summary?: Awaited<ReturnType<typeof readBehaviorReport>>["summary"];
}) {
  const t = useAdminT();
  const locale = useLocale();
  const metrics = [
    { title: t("behavior.visit"), value: summary?.visits },
    { title: t("behavior.viewProduct"), value: summary?.viewedProduct },
    { title: t("behavior.add"), value: summary?.addedUsers },
    { title: t("behavior.enterCheckout"), value: summary?.checkout },
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ title, value }) => (
          <div
            key={title}
            data-admin-overview-card
            className="min-w-0 rounded-lg border border-neutral-200 bg-white p-4"
          >
            <p className="text-sm text-neutral-600">{title}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {value === undefined ? (
                <span
                  aria-hidden="true"
                  className="inline-block h-[0.9em] w-16 rounded-md bg-[var(--admin-hover)] motion-safe:animate-pulse"
                />
              ) : (
                formatQuantity(locale, Number(value), "person")
              )}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-neutral-500">{t("behavior.note")}</p>
    </>
  );
}
