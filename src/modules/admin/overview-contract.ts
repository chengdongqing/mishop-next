import { OrderStatus } from "@/enums/order";
export const overviewQueueStatuses = [
  OrderStatus.PENDING_PAYMENT,
  OrderStatus.PENDING_PACKING,
  OrderStatus.PENDING_SHIPPING,
] as const;

export type SalesPeriod = "day" | "month" | "year" | "range";
export type OverviewSelection = { period: SalesPeriod; date: string; endDate?: string };
export type OverviewView = "orders" | "products" | "users" | "behavior";
export const maxOverviewRangeDays = 1830;
export function isDateKey(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1000-01-01" ||
    value > "9998-12-31"
  )
    return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function rangeDays(start: string, end: string) {
  return (
    Math.round((Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) / 86400000) + 1
  );
}
export function validOverviewRange(start: unknown, end: unknown, today: string) {
  return (
    isDateKey(start) &&
    isDateKey(end) &&
    start <= end &&
    end <= today &&
    rangeDays(start, end) <= maxOverviewRangeDays
  );
}
export function resolveOverviewSelection(
  period: unknown,
  date: unknown,
  today: string,
  rawEnd?: unknown,
): OverviewSelection {
  const p = period === "month" || period === "year" || period === "range" ? period : "day";
  const anchor = isDateKey(date) && date <= today ? date : today;
  if (p === "range")
    return validOverviewRange(anchor, rawEnd, today)
      ? { period: p, date: anchor, endDate: rawEnd as string }
      : { period: p, date: today, endDate: today };
  return {
    period: p,
    date:
      p === "month"
        ? anchor.slice(0, 7) + "-01"
        : p === "year"
          ? anchor.slice(0, 4) + "-01-01"
          : anchor,
  };
}
// Preserve the custom range in the URL, but show hours for any single date.
export function reportSelection(selection: OverviewSelection): OverviewSelection {
  return selection.period === "range" && selection.date === selection.endDate
    ? { period: "day", date: selection.date }
    : selection;
}

export function overviewWindow(selection: OverviewSelection) {
  const start = selection.date;
  const d = new Date(
    (selection.period === "range" ? (selection.endDate ?? start) : start) + "T00:00:00Z",
  );
  if (selection.period === "day" || selection.period === "range") d.setUTCDate(d.getUTCDate() + 1);
  else if (selection.period === "month") d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return { start, end: d.toISOString().slice(0, 10) };
}
export function overviewHref(view: OverviewView, selection: OverviewSelection) {
  const params = new URLSearchParams({ view, period: selection.period, date: selection.date });
  if (selection.endDate) params.set("to", selection.endDate);
  return "/admin?" + params.toString();
}
export function changeOverviewPeriod(
  selection: OverviewSelection,
  period: SalesPeriod,
  today: string,
) {
  const current = resolveOverviewSelection(selection.period, today, today, today);
  const anchor = current.date === selection.date ? today : selection.date;
  if (period === "range") return resolveOverviewSelection(period, anchor, today, anchor);
  return resolveOverviewSelection(period, anchor, today);
}
export function rangeBuckets(selection: OverviewSelection, today: string) {
  const { start, end } = overviewWindow(selection);
  const last =
    end <= today
      ? end
      : new Date(Date.parse(today + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  const days = rangeDays(start, selection.endDate ?? start);
  const monthly = days > 62;
  const keys: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  if (monthly) d.setUTCDate(1);
  while (d.toISOString().slice(0, 10) < last) {
    keys.push(d.toISOString().slice(0, monthly ? 7 : 10));
    if (monthly) d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCDate(d.getUTCDate() + 1);
  }
  return { pattern: monthly ? "%Y-%m" : "%Y-%m-%d", keys };
}

/** Database calendar labels for registration and traffic series. Exclude
 * future buckets and dates outside a rolling retention window. */
export function overviewSeries(
  window: ReturnType<typeof overviewWindow> & {
    selection: OverviewSelection;
    today: string;
    hour: number;
  },
  retentionDays?: number,
) {
  const { start, end, today, hour, selection } = window;
  const offset = (date: string, n: number) =>
    new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const earliest = retentionDays ? offset(today, -retentionDays) : start;
  if (selection.period === "day") {
    const first = start === earliest && retentionDays ? hour : 0;
    const last = start === today ? hour : 23;
    return {
      pattern: "%H:00",
      keys:
        start < earliest
          ? []
          : Array.from(
              { length: last - first + 1 },
              (_, i) => String(i + first).padStart(2, "0") + ":00",
            ),
    };
  }
  const date = start < earliest ? earliest : start;
  if (date >= end) return { pattern: "%Y-%m-%d", keys: [] };
  return rangeBuckets({ period: "range", date, endDate: offset(end, -1) }, today);
}
