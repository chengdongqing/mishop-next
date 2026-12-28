"use client";
import { useEffect, useRef, useState } from "react";
import { Select } from "antd";
import { EyeIcon } from "@heroicons/react/24/outline";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import type { ErrorDetail } from "@/modules/diagnostics/error-details";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { AdminRefreshButton } from "@/components/admin/collection-controls";
import { ColumnChart, LineChart } from "@/components/ui/charts";
import { FitNumeric } from "@/components/ui/fit-numeric";
import AdminModal from "@/components/admin/admin-modal";
import Pagination from "@/components/ui/pagination";
import {
  kinds,
  levels,
  normalizeLogFilter,
  logPageSize,
  type LogFilter,
  type LogEvent,
  type LogSummary,
} from "@/modules/diagnostics/contract";
import type { AuditEntry } from "@/modules/diagnostics/read";
import { refreshDiagnostics } from "./actions";

type Snapshot = LogSummary & {
  available: boolean;
  actors?: Record<number, { name: string | null; admin: boolean }>;
};
export default function DiagnosticsPanel({
  initial,
  audits,
}: {
  initial: Snapshot;
  audits: AuditEntry[] | null;
}) {
  const t = useAdminT(),
    locale = useLocale();
  const [snapshot, setSnapshot] = useState(initial);
  const [filter, setFilter] = useState(normalizeLogFilter());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(!initial.available);
  const [detail, setDetail] = useState<LogEvent | null>(null);
  const [detailActor, setDetailActor] = useState("");
  const request = useRef(0);
  const pending = useRef(false);
  const currentFilter = useRef(filter);
  const formatTime = (at: number) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" }).format(at);
  const formatBucket = (at: number) =>
    new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(at);
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  async function refresh(next = currentFilter.current, foreground = false) {
    if (pending.current && !foreground) return;
    const id = ++request.current;
    pending.current = true;
    if (foreground) setBusy(true);
    try {
      const data = await refreshDiagnostics(next);
      if (id !== request.current) return;
      setFailed(!data.available);
      if (data.available) setSnapshot(data);
    } catch {
      if (id === request.current) setFailed(true);
    } finally {
      if (id === request.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  function change(next: Partial<LogFilter>) {
    const value = normalizeLogFilter({ ...filter, page: 1, ...next });
    currentFilter.current = value;
    setFilter(value);
    void refresh(value, true);
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && currentFilter.current.page === 1)
        void refresh();
    }, 15000);
    function invalidatePending() {
      request.current++;
      pending.current = false;
    }
    return () => {
      clearInterval(timer);
      invalidatePending();
    };
  }, []);
  const metrics = [
    [t("logs.requests"), number.format(snapshot.requests)],
    [t("logs.visits"), number.format(snapshot.visits)],
    [
      t("logs.errors"),
      snapshot.requests ? percent.format(snapshot.failures / snapshot.requests) : "—",
    ],
    [t("logs.runtimeErrors"), number.format(snapshot.runtimes)],
    [t("logs.latency"), snapshot.p95 === null ? "—" : number.format(snapshot.p95) + " ms"],
  ];
  const labels = snapshot.buckets.map((bucket) => ({
    key: bucket.at,
    label: formatBucket(bucket.at),
  }));
  const all = { value: "all" as const, label: t("common.all") };
  function actor(event: LogEvent) {
    if (!event.userId)
      return t(event.auth === "anonymous" ? "logs.actorAnonymous" : "logs.actorUnknown");
    const account = snapshot.actors?.[event.userId];
    if (!account)
      return "#" + event.userId + (snapshot.actors ? " · " + t("logs.actorDeleted") : "");
    return (
      (account.name || "#" + event.userId) +
      (account.name ? " · #" + event.userId : "") +
      (account.admin ? " · " + t("logs.actorAdmin") : "")
    );
  }
  const detailFields = detail
    ? [
        [t("logs.eventId"), detail.id],
        [t("logs.requestId"), detail.requestId ?? "—"],
        [t("logs.time"), formatTime(detail.at)],
        [t("logs.timeUTC"), new Date(detail.at).toISOString()],
        [t("logs.serverTimezone"), detail.timezone ?? t("logs.unknown")],
        [t("logs.clientTimezone"), detail.clientTimezone ?? t("logs.unknown")],
        [t("logs.ip"), detail.ip ?? t("logs.unknown")],
        [t("logs.actor"), detailActor],
        [t("logs.kind"), t(`logs.${detail.kind}`)],
        [t("logs.level"), t(`logs.${detail.level}`)],
        [t("logs.route"), detail.route],
        [
          t("logs.method"),
          detail.method === "OTHER"
            ? t(detail.kind === "runtime" ? "logs.background" : "logs.nonHttp")
            : detail.method,
        ],
        [t("logs.occurrences"), detail.occurrences ?? 1],
        [t("logs.firstOccurred"), detail.firstAt ? formatTime(detail.firstAt) : undefined],
        [t("logs.status"), detail.status],
        [
          t("logs.duration"),
          detail.durationMs === undefined ? undefined : detail.durationMs + " ms",
        ],
        [t("logs.source"), detail.source ? t(`logs.source.${detail.source}`) : undefined],
        [t("logs.errorClass"), detail.error],
        [t("logs.errorCode"), detail.errorCode],
        [t("logs.frame"), detail.frame],
        [t("logs.stage"), detail.stage],
        [t("logs.fingerprint"), detail.fingerprint],
      ]
    : [];
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <Select
          aria-label={t("logs.window")}
          value={filter.hours}
          onChange={(hours) => change({ hours })}
          options={[1, 6, 24].map((hours) => ({
            value: hours,
            label: t(hours === 1 ? "logs.h1" : hours === 6 ? "logs.h6" : "logs.h24"),
          }))}
          className="min-w-32"
        />
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className="text-xs text-neutral-500">
            {t("logs.lastUpdate", { time: formatTime(snapshot.now) })}
          </span>
          <AdminRefreshButton
            loading={busy}
            onRefresh={() => void refresh(currentFilter.current, true)}
          />
        </div>
      </div>
      {failed && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300 px-4 py-3 text-sm text-[var(--color-text-primary)]"
        >
          {t("logs.unavailable")}
        </p>
      )}
      <p className="text-xs text-neutral-500">
        {t("logs.retention")}
        {snapshot.capacityReached ? " " + t("logs.capacity") : ""}
      </p>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {metrics.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">{label}</p>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              <FitNumeric value={snapshot.available ? value : "—"} />
            </div>
          </div>
        ))}
      </div>
      {snapshot.available && (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <LineChart
            title={t("logs.visitTrend")}
            data={labels.map((label, i) => ({ ...label, value: snapshot.buckets[i].visits }))}
            locale={locale}
            unit="event"
          />
          <ColumnChart
            title={t("logs.errorTrend")}
            subtitle={t("logs.errorNote")}
            data={labels.map((label, i) => ({
              ...label,
              value: snapshot.buckets[i].failures,
              color: "#e65d60",
            }))}
            locale={locale}
            unit="event"
          />
        </div>
      )}
      <section className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t("logs.events")}</h2>
          <div className="flex min-w-0 flex-wrap gap-2">
            <Select
              aria-label={t("logs.kind")}
              value={filter.kind}
              onChange={(kind) => change({ kind })}
              options={[
                { ...all, label: t("logs.kind") + " · " + all.label },
                ...kinds.map((value) => ({ value, label: t(`logs.${value}`) })),
              ]}
              className="min-w-32"
            />
            <Select
              aria-label={t("logs.level")}
              value={filter.level}
              onChange={(level) => change({ level })}
              options={[
                { ...all, label: t("logs.level") + " · " + all.label },
                ...levels.map((value) => ({ value, label: t(`logs.${value}`) })),
              ]}
              className="min-w-28"
            />
            <Select
              aria-label={t("logs.status")}
              value={filter.status}
              onChange={(status) => change({ status })}
              options={[
                { ...all, label: t("logs.status") + " · " + all.label },
                ...["2xx", "3xx", "4xx", "5xx"].map((value) => ({ value, label: value })),
              ]}
              className="min-w-28"
            />
          </div>
        </div>
        <div data-admin-collection-view="list">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[930px] text-start text-sm tabular-nums">
              <thead>
                <tr className="text-start text-neutral-500">
                  {[
                    "time",
                    "level",
                    "kind",
                    "method",
                    "route",
                    "actor",
                    "ip",
                    "status",
                    "duration",
                  ].map((key) => (
                    <th
                      scope="col"
                      key={key}
                      className="whitespace-nowrap p-3 text-start font-medium"
                    >
                      {t(`logs.${key}` as "logs.time")}
                    </th>
                  ))}
                  <th
                    scope="col"
                    data-admin-sticky-action
                    className="p-3 text-center font-semibold"
                  >
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {snapshot.events.map((event) => (
                  <tr key={event.id} className="border-b border-neutral-200 bg-white">
                    <td className="whitespace-nowrap p-3">{formatTime(event.at)}</td>
                    <td className="whitespace-nowrap p-3">
                      <span
                        className={
                          event.level === "error"
                            ? "font-medium text-red-500"
                            : event.level === "warning"
                              ? "font-medium text-amber-600"
                              : "text-neutral-500"
                        }
                      >
                        {t(`logs.${event.level}`)}
                        {(event.occurrences ?? 1) > 1 ? " × " + event.occurrences : ""}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3">{t(`logs.${event.kind}`)}</td>
                    <td className="p-3">
                      <bdi>
                        {event.method === "OTHER"
                          ? t(event.kind === "runtime" ? "logs.background" : "logs.nonHttp")
                          : event.method}
                      </bdi>
                    </td>
                    <td className="p-3">
                      <code dir="ltr" className="text-xs">
                        {event.route}
                      </code>
                    </td>
                    <td className="max-w-44 p-3">
                      <span className="block truncate" title={actor(event)}>
                        {actor(event)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3 text-xs">
                      <bdi>{event.ip ?? "—"}</bdi>
                    </td>
                    <td className="p-3">
                      <bdi
                        className={`rounded-full px-2 py-1 text-xs font-semibold tabular-nums ${event.status ? (event.status >= 500 ? "bg-red-500/10 text-red-500" : event.status >= 400 ? "bg-amber-500/10 text-amber-600" : event.status >= 200 && event.status < 300 ? "bg-emerald-500/10 text-emerald-600" : "bg-neutral-500/10 text-neutral-500") : "text-neutral-500"}`}
                      >
                        {event.status ?? "—"}
                      </bdi>
                    </td>
                    <td className="whitespace-nowrap p-3">
                      <bdi>{event.durationMs === undefined ? "—" : event.durationMs + " ms"}</bdi>
                    </td>
                    <td data-admin-sticky-action className="whitespace-nowrap p-3 text-center">
                      <AdminRowActions>
                        <AdminRowAction
                          label={t("logs.details")}
                          icon={<EyeIcon className="size-[18px] shrink-0" aria-hidden="true" />}
                          onClick={() => {
                            setDetail(event);
                            setDetailActor(actor(event));
                          }}
                        />
                      </AdminRowActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!snapshot.events.length && (
              <p className="p-8 text-center text-sm text-neutral-500">
                {failed ? t("logs.unavailable") : t("common.empty")}
              </p>
            )}
          </div>
        </div>
        <Pagination
          current={snapshot.page}
          total={snapshot.total}
          pageSize={logPageSize}
          showTotal
          compact
          disabled={busy}
          onChange={(page) => change({ page })}
        />
      </section>
      <section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4">
        <h2 className="text-lg font-semibold">{t("logs.audit")}</h2>
        <p className="my-2 text-xs text-neutral-500">{t("logs.auditNote")}</p>
        {audits?.length ? (
          <ul className="divide-y divide-neutral-200">
            {audits.map((row) => (
              <li
                key={row.kind + row.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span>
                  {t(`logs.audit.${row.kind}`)}{" "}
                  <bdi className="text-xs text-neutral-500">#{row.id}</bdi>
                </span>
                <time
                  className="text-xs text-neutral-500"
                  dateTime={new Date(row.at).toISOString()}
                >
                  {formatTime(row.at)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-sm text-neutral-500">
            {audits === null ? t("logs.unavailable") : t("common.empty")}
          </p>
        )}
      </section>
      <AdminModal
        title={t("logs.details")}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
      >
        <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 text-sm">
          {detailFields
            .filter(([, value]) => value !== undefined)
            .map(([label, value]) => (
              <div className="contents" key={label}>
                <dt className="text-neutral-500">{label}</dt>
                <dd className="min-w-0 wrap-anywhere">
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
        </dl>
        {detail?.detail && (
          <div className="mt-5 border-t border-neutral-200 pt-4">
            <ErrorDetails value={detail.detail} />
          </div>
        )}
        <p className="mt-3 text-xs text-neutral-500">{t("logs.ipNote")}</p>
      </AdminModal>
    </>
  );
}

function ErrorDetails({ value, depth = 0 }: { value: ErrorDetail; depth?: number }) {
  const t = useAdminT();
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="font-semibold">
        {t(depth === 0 ? "logs.message" : "logs.cause")} · {value.error}
        {value.errorCode ? " · " + value.errorCode : ""}
      </h3>
      <p className="text-sm text-neutral-600">{t(`logs.message.${value.message}`)}</p>
      {value.frames.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-neutral-500">{t("logs.stack")}</p>
          <ol
            dir="ltr"
            className="max-h-64 overflow-auto rounded-xl bg-neutral-500/10 p-3 text-xs tabular-nums"
          >
            {value.frames.map((frame, i) => (
              <li key={i} className="break-all py-1">
                <code>
                  {i + 1}. {frame}
                </code>
              </li>
            ))}
          </ol>
        </div>
      )}
      {value.truncated && <p className="text-xs text-neutral-500">{t("logs.stackTruncated")}</p>}
      {value.cause && (
        <div className="mt-4 border-s border-neutral-200 ps-3">
          <ErrorDetails value={value.cause} depth={depth + 1} />
        </div>
      )}
    </section>
  );
}
