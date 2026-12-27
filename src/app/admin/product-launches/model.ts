import type { findLaunchProducts, readLaunchAdmin } from "@/modules/product-launch/admin";
export type LaunchRow = Awaited<ReturnType<typeof readLaunchAdmin>>[number];
export type LaunchOption = Awaited<ReturnType<typeof findLaunchProducts>>[number];
export type LaunchStatus = "upcoming" | "open" | "paused";
export type LaunchFilter = "all" | LaunchStatus;
export type LaunchDraft = {
  product: LaunchOption | null;
  status: "scheduled" | "paused";
  startsAt: string | null;
  expected: { status: LaunchRow["launchStatus"]; startsAt: string | null };
};
export function asIso(value: string | null) {
  if (!value) return null;
  const time = Date.parse(
    value.replace(" ", "T") + (/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? "" : "Z"),
  );
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
export function launchStatus(row: LaunchRow, now: number): LaunchStatus {
  const start = asIso(row.launchStartsAt);
  return row.launchStatus === "paused" || !start
    ? "paused"
    : Date.parse(start) > now
      ? "upcoming"
      : "open";
}
export function launchCounts(rows: LaunchRow[], now: number) {
  const counts = { all: rows.length, upcoming: 0, open: 0, paused: 0 };
  for (const row of rows) counts[launchStatus(row, now)]++;
  return counts;
}
export function filterLaunches(
  rows: LaunchRow[],
  query: string,
  filter: LaunchFilter,
  now: number,
) {
  const text = query.trim().toLocaleLowerCase();
  return rows.filter(
    (row) =>
      (filter === "all" || launchStatus(row, now) === filter) &&
      (!text ||
        row.name.toLocaleLowerCase().includes(text) ||
        String(row.id) === text.replace(/^#/, "")),
  );
}
export function toDraft(row?: LaunchRow): LaunchDraft {
  return row
    ? {
        product: row,
        status: row.launchStatus ?? "scheduled",
        startsAt: asIso(row.launchStartsAt),
        expected: { status: row.launchStatus, startsAt: row.launchStartsAt },
      }
    : {
        product: null,
        status: "scheduled",
        startsAt: null,
        expected: { status: null, startsAt: null },
      };
}
export function draftIssue(draft: LaunchDraft, now: number) {
  if (!draft.product?.enabled) return "productRequired" as const;
  const start = Date.parse(draft.startsAt ?? "");
  if (!Number.isFinite(start) || start < 0 || start > now + 366 * 86400000)
    return "timeRequired" as const;
  if (draft.status === "scheduled" && draft.expected.status === null && start <= now)
    return "futureRequired" as const;
  return null;
}
export function payload(draft: LaunchDraft) {
  return {
    productId: draft.product?.id,
    status: draft.status,
    startsAt: draft.startsAt,
    expected: draft.expected,
  };
}
export function remainingParts(start: number, now: number) {
  const minutes = Math.max(0, Math.ceil((start - now) / 60000));
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}
