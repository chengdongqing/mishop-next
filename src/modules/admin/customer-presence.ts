import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents as events, customerStatusEvents, users } from "@/lib/schema";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";

export type PresenceState = "online" | "offline" | "unknown";
export type CustomerPresence = { id: number; state: PresenceState; lastSeen: Date | null };
export const presenceMinutes = 5;

export function classifyPresence(enabled: boolean, optIn: boolean, active: boolean): PresenceState {
  if (!enabled) return "offline";
  return !optIn ? "unknown" : active ? "online" : "offline";
}
export async function readCustomerPresence(ids: number[]): Promise<CustomerPresence[]> {
  const reader = await requireCatalogReader("/admin/customers");
  if (!reader.canReadCustomers || !reader.canManageCustomers) forbidden();
  if (!ids.length) return [];
  if (ids.length > 20 || ids.some((id) => !Number.isSafeInteger(id) || id <= 0))
    throw Error("客户列表无效");
  const db = getDatabase();
  const logout = db
    .select({
      userId: customerStatusEvents.userId,
      time: max(customerStatusEvents.createdAt).as("last_logout"),
    })
    .from(customerStatusEvents)
    .where(
      and(
        inArray(customerStatusEvents.userId, ids),
        eq(customerStatusEvents.action, "force_logout"),
      ),
    )
    .groupBy(customerStatusEvents.userId)
    .as("logout");
  const rows = await db
    .select({
      id: users.id,
      enabled: users.enabled,
      optIn: users.analyticsOptIn,
      lastSeen: max(events.createdAt),
      active: sql<number>`case when max(${events.createdAt}) >= date_sub(now(),interval ${presenceMinutes} minute) and (max(${logout.time}) is null or max(${events.createdAt}) > max(${logout.time})) then 1 else 0 end`,
    })
    .from(users)
    .leftJoin(events, eq(users.id, events.userId))
    .leftJoin(logout, eq(users.id, logout.userId))
    .where(inArray(users.id, ids))
    .groupBy(users.id, users.enabled, users.analyticsOptIn);
  return rows.map((row) => ({
    id: row.id,
    state: classifyPresence(row.enabled, row.optIn, Number(row.active) === 1),
    lastSeen: row.optIn ? row.lastSeen : null,
  }));
}
