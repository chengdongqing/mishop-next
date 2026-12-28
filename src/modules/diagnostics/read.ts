import "server-only";
import { getRedis } from "@/infrastructure/redis";
import { getDatabase } from "@/infrastructure/database";
import {
  publicationEvents,
  catalogEditEvents,
  orderFulfillmentEvents,
  customerStatusEvents,
  contentEditEvents,
  reviewModerationEvents,
  adminPermissionEvents,
  roleEvents,
  users,
  adminReaders,
} from "@/lib/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { requireAdminPermission } from "@/modules/admin/catalog";
import { retentionMs, maxEvents, summarizeLogs, parseLogEvent, type LogFilter } from "./contract";
import { diagnosticsKey } from "./recorder";
export async function readDiagnostics(input: Partial<LogFilter>) {
  await requireAdminPermission("canReadDiagnostics", "/admin/logs");
  const now = Date.now();
  try {
    const redis = getRedis();
    const key = diagnosticsKey();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raw = await Promise.race([
      redis.zrevrangebyscore(key, now, now - retentionMs, "LIMIT", 0, maxEvents),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Diagnostic storage timeout")), 1800);
      }),
    ]).finally(() => clearTimeout(timer));
    const events = raw.flatMap((row) => {
      const event = parseLogEvent(row);
      return event ? [event] : [];
    });
    const summary = summarizeLogs(events, input, now);
    const ids = [
      ...new Set(summary.events.flatMap((event) => (event.userId ? [event.userId] : []))),
    ];
    let actors: Record<number, { name: string | null; admin: boolean }> | undefined;
    if (ids.length) {
      try {
        const rows = await getDatabase()
          .select({ id: users.id, name: users.name, admin: adminReaders.userId })
          .from(users)
          .leftJoin(adminReaders, eq(users.id, adminReaders.userId))
          .where(inArray(users.id, ids));
        actors = Object.fromEntries(
          rows.map((row) => [row.id, { name: row.name, admin: !!row.admin }]),
        );
      } catch {
        /* IDs remain valid, display names temporarily unavailable. */
      }
    }
    return { ...summary, available: true, actors };
  } catch {
    return { ...summarizeLogs([], input, now), available: false };
  }
}
export async function readDiagnosticAudits() {
  await requireAdminPermission("canReadDiagnostics", "/admin/logs");
  const db = getDatabase();
  const sources = {
    publication: publicationEvents,
    catalog: catalogEditEvents,
    fulfillment: orderFulfillmentEvents,
    customer: customerStatusEvents,
    content: contentEditEvents,
    review: reviewModerationEvents,
    permissions: adminPermissionEvents,
    role: roleEvents,
  };
  const rows = await Promise.all(
    Object.entries(sources).map(async ([kind, table]) =>
      (
        await db
          .select({ id: table.id, at: table.createdAt })
          .from(table)
          .orderBy(desc(table.id))
          .limit(8)
      ).map((row) => ({
        id: String(row.id),
        at: row.at.getTime(),
        kind: kind as keyof typeof sources,
      })),
    ),
  );
  return rows
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, 20);
}
export type AuditEntry = Awaited<ReturnType<typeof readDiagnosticAudits>>[number];
