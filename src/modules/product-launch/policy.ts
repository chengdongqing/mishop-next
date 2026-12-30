import { sql, eq, inArray, and, isNull } from "drizzle-orm";
import { products, productSkus } from "@/lib/schema";
import type { Database, Transaction } from "@/infrastructure/database";
import { CartError } from "@/modules/cart/rules";
import { getRedis } from "@/infrastructure/redis";

export const launchFields = {
  launchStatus: products.launchStatus,
  launchStartsAt: products.launchStartsAt,
};
export type LaunchRow = {
  id: number;
  launchStatus: "scheduled" | "paused" | null;
  launchStartsAt: string | null;
};
export type LaunchState = "ordinary" | "upcoming" | "paused" | "rush" | "open";
export const launchWindowMs = 3600000;
export const launchBlocked = "新品尚未开售";
export const launchPaused = "新品首发已暂停";
export const launchBusy = "新品抢购请求较多，请稍后重试";
export function launchTime(value: string | null) {
  if (!value) return NaN;
  return Date.parse(value.replace(" ", "T") + (/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? "" : "Z"));
}
export function launchState(row: LaunchRow, now: number): LaunchState {
  if (row.launchStatus === null) return "ordinary";
  const starts = launchTime(row.launchStartsAt);
  if (row.launchStatus !== "scheduled" || !Number.isFinite(starts)) return "paused";
  if (starts > now) return "upcoming";
  return now < starts + launchWindowMs ? "rush" : "open";
}
export async function databaseClock(db: Database | Transaction) {
  const [rows] = await db.execute(
    sql`SELECT TIMESTAMPDIFF(MICROSECOND,'1970-01-01 00:00:00',UTC_TIMESTAMP(3))/1000 now_ms`,
  );
  const now = Number((rows as unknown as { now_ms: number }[])[0]?.now_ms);
  if (!Number.isFinite(now)) throw new Error("Database clock unavailable");
  return now;
}
export function assertLaunchOpen(row: LaunchRow, now: number) {
  const state = launchState(row, now);
  if (state === "upcoming") throw new CartError(launchBlocked);
  if (state === "paused") throw new CartError(launchPaused);
  return state;
}
type Admission = ReadonlyMap<number, string | null>;
const lua = `local g=tonumber(redis.call('GET',KEYS[1]) or '0'); if g>=30 then return 0 end; local u=tonumber(redis.call('GET',KEYS[2]) or '0'); if u>=3 then return 0 end; if redis.call('INCR',KEYS[1])==1 then redis.call('PEXPIRE',KEYS[1],1000) end; if redis.call('INCR',KEYS[2])==1 then redis.call('PEXPIRE',KEYS[2],1000) end; return 1`;
export async function admitLaunch(userId: number, operation: "cart" | "checkout") {
  try {
    return (
      Number(
        await getRedis().eval(
          lua,
          2,
          `mishop:launch:admit:${operation}:global`,
          `mishop:launch:admit:${operation}:user:${userId}`,
        ),
      ) === 1
    );
  } catch {
    return false;
  }
}
/** Preflight before holding transaction locks. SKU IDs are chosen by the server/validated input.
 * Normal products never touch the admission limiter. A concurrent schedule change is checked
 * against the exact admitted launch configuration under product locks before any write. */
export async function preflightLaunch(
  db: Database,
  userId: number,
  skuIds: number[],
  operation: "cart" | "checkout",
): Promise<Admission> {
  const ids = [...new Set(skuIds)];
  if (!ids.length) return new Map();
  const rows = await db
    .select({ id: products.id, ...launchFields })
    .from(productSkus)
    .innerJoin(products, eq(products.id, productSkus.productId))
    .where(and(inArray(productSkus.id, ids), isNull(productSkus.deletedAt)));
  const planned = rows.filter((p) => p.launchStatus !== null);
  if (!planned.length) return new Map();
  const now = await databaseClock(db);
  const rush = planned.filter((p) => assertLaunchOpen(p, now) === "rush");
  if (rush.length && !(await admitLaunch(userId, operation))) throw new CartError(launchBusy);
  return new Map(rush.map((p) => [p.id, p.launchStartsAt]));
}
/** Must be called after the caller holds product SHARE/UPDATE locks. */
export async function assertLaunchTransaction(
  tx: Transaction,
  rows: LaunchRow[],
  admission?: Admission,
) {
  if (!rows.some((p) => p.launchStatus !== null)) return;
  // UTC evaluated after any lock wait, never at render/client time.
  const now = await databaseClock(tx);
  for (const row of rows) {
    const state = assertLaunchOpen(row, now);
    if (state === "rush" && admission && admission.get(row.id) !== row.launchStartsAt)
      throw new CartError(launchBusy);
  }
}
