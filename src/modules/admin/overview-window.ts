import { orders } from "@/lib/schema";
import { sql, type SQLWrapper } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
import { resolveOverviewSelection, overviewWindow, type SalesPeriod } from "./overview-contract";
export async function readOverviewClock() {
  const [rows] = await getDatabase().$client.query<RowDataPacket[]>(
    "SELECT date_format(utc_timestamp()+interval 8 hour,'%Y-%m-%d') AS today,hour(utc_timestamp()+interval 8 hour) AS hour",
  );
  return { today: String(rows[0].today), hour: Number(rows[0].hour) };
}
export async function readOverviewWindow(period: SalesPeriod, date?: string, endDate?: string) {
  const clock = await readOverviewClock();
  const selection = resolveOverviewSelection(period, date, clock.today, endDate);
  return { ...overviewWindow(selection), ...clock, selection };
}

// Shop reports use Asia/Shanghai (+08). The schema defines payment_time
// as UTC DATETIME (Drizzle writes ISO UTC). TIMESTAMP columns instead represent
// instants: use their epoch, independent of the connection's display zone.
export function shopTime(column: SQLWrapper) {
  return column === orders.paymentTime
    ? sql`date_add(${column},interval 8 hour)`
    : sql`timestampadd(second,unix_timestamp(${column}),'1970-01-01 08:00:00')`;
}
function reportBound(column: SQLWrapper, local: SQLWrapper) {
  const utc = sql`date_sub(${local},interval 8 hour)`;
  if (column === orders.paymentTime) return utc;
  // Convert the constant boundary back to session time, keeping the indexed
  // timestamp bare in WHERE. Dates before the TIMESTAMP epoch cannot have rows.
  return sql`coalesce(from_unixtime(timestampdiff(second,'1970-01-01 00:00:00',${utc})),${utc})`;
}
export function reportScope(column: SQLWrapper, start: string, end: string, prior = false) {
  const boundary = (key: string) => {
    if (!prior) return reportBound(column, sql`cast(${key} as datetime)`);
    const date = key.endsWith("-02-29") ? key.slice(0, 4) + "-03-01" : key;
    return reportBound(column, sql`date_sub(cast(${date} as datetime),interval 1 year)`);
  };
  const cutoff = prior
    ? reportBound(column, sql`date_sub(date_add(utc_timestamp(),interval 8 hour),interval 1 year)`)
    : column === orders.paymentTime
      ? sql`utc_timestamp()`
      : sql`now()`;
  return sql`${column}>=${boundary(start)} and ${column}<${boundary(end)} and ${column}<=${cutoff}`;
}
export function yearAgoScope(column: SQLWrapper, start: string, end: string) {
  return reportScope(column, start, end, true);
}
export function alignHistory<T>(keys: string[], rows: T[], keyOf: (row: T) => string, empty: T) {
  const prior = new Map(rows.map((row) => [keyOf(row), row]));
  const series = keys.map((key) => {
    if (key.endsWith("-02-29")) return null;
    const last = key.includes(":")
      ? key
      : String(Number(key.slice(0, 4)) - 1).padStart(4, "0") + key.slice(4);
    return prior.get(last) ?? empty;
  });
  return series.some((v) => v !== null && v !== empty) ? series : undefined;
}
