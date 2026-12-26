import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, lte, ne, or } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { authSessions, users } from "@/lib/schema";
import { safeDevice, type DeviceInfo } from "./device-info";

export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
const touchInterval = 5 * 60 * 1000;
export function sessionId(value: unknown): string | null {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
function owned(id: string, userId: number, version: number) {
  return and(
    eq(authSessions.id, id),
    eq(authSessions.userId, userId),
    eq(authSessions.sessionVersion, version),
  );
}
export async function createTrackedSession(
  userId: number,
  version: number,
  method: string,
  device?: DeviceInfo,
) {
  const id = randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE * 1000);
  try {
    return await getDatabase().transaction(async (tx) => {
      const [user] = await tx
        .select({ enabled: users.enabled, version: users.sessionVersion })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (!user?.enabled || user.version !== version) return null;
      await tx
        .delete(authSessions)
        .where(
          and(
            eq(authSessions.userId, userId),
            or(ne(authSessions.sessionVersion, version), lte(authSessions.expiresAt, now)),
          ),
        );
      await tx.insert(authSessions).values({
        id,
        userId,
        sessionVersion: version,
        loginMethod: ["password", "email-code", "github", "google", "wechat", "alipay"].includes(
          method,
        )
          ? method
          : "unknown",
        ...safeDevice(device),
        loginAt: now,
        lastActivityAt: now,
        expiresAt,
      });
      return id;
    });
  } catch {
    // Do not issue an unmanaged JWT if the device registry is unavailable.
    console.warn("Login device registry unavailable");
    return null;
  }
}
export async function validateTrackedSession(userId: number, version: number, id: string) {
  const now = new Date();
  try {
    const [row] = await getDatabase()
      .select({ lastActivityAt: authSessions.lastActivityAt })
      .from(authSessions)
      .innerJoin(users, eq(users.id, authSessions.userId))
      .where(
        and(
          owned(id, userId, version),
          gt(authSessions.expiresAt, now),
          eq(users.enabled, true),
          eq(users.sessionVersion, version),
        ),
      )
      .limit(1);
    if (!row) return false;
    // At most one timestamp write per session per five minutes. This is a
    // security heartbeat, not behavioral analytics; no page or URL is stored.
    const cutoff = new Date(now.getTime() - touchInterval);
    if (row.lastActivityAt <= cutoff)
      await getDatabase()
        .update(authSessions)
        .set({ lastActivityAt: now })
        .where(
          and(
            owned(id, userId, version),
            gt(authSessions.expiresAt, now),
            lte(authSessions.lastActivityAt, cutoff),
          ),
        );
    return true;
  } catch {
    return false;
  }
}
export async function rotateTrackedSession(
  userId: number,
  id: string,
  previousVersion: number,
  nextVersion: number,
) {
  try {
    return await getDatabase().transaction(async (tx) => {
      const [user] = await tx
        .select({ enabled: users.enabled, version: users.sessionVersion })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (!user?.enabled || user.version !== nextVersion) return false;
      const now = new Date();
      const [result] = await tx
        .update(authSessions)
        .set({ sessionVersion: nextVersion, lastActivityAt: now })
        .where(and(owned(id, userId, previousVersion), gt(authSessions.expiresAt, now)));
      if (!result.affectedRows) return false;
      await tx
        .delete(authSessions)
        .where(and(eq(authSessions.userId, userId), ne(authSessions.sessionVersion, nextVersion)));
      return true;
    });
  } catch {
    return false;
  }
}
export async function revokeTrackedSession(userId: number, version: number, id: string) {
  if (!sessionId(id)) return false;
  try {
    return await getDatabase().transaction(async (tx) => {
      const [user] = await tx
        .select({ enabled: users.enabled, version: users.sessionVersion })
        .from(users)
        .where(eq(users.id, userId))
        .for("update");
      if (!user?.enabled || user.version !== version) return false;
      const [deleted] = await tx.delete(authSessions).where(owned(id, userId, version));
      return deleted.affectedRows > 0;
    });
  } catch {
    return false;
  }
}
export async function listTrackedSessions(userId: number, version: number) {
  try {
    const rows = await getDatabase()
      .select({
        id: authSessions.id,
        browser: authSessions.browserFamily,
        os: authSessions.osFamily,
        method: authSessions.loginMethod,
        loginAt: authSessions.loginAt,
        lastActivityAt: authSessions.lastActivityAt,
        expiresAt: authSessions.expiresAt,
      })
      .from(authSessions)
      .innerJoin(users, eq(users.id, authSessions.userId))
      .where(
        and(
          eq(authSessions.userId, userId),
          eq(authSessions.sessionVersion, version),
          eq(users.sessionVersion, version),
          eq(users.enabled, true),
          gt(authSessions.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(authSessions.lastActivityAt));
    return {
      available: true as const,
      rows: rows.map((row) => ({
        ...row,
        loginAt: row.loginAt.toISOString(),
        lastActivityAt: row.lastActivityAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
      })),
    };
  } catch {
    return { available: false as const, rows: [] };
  }
}

/** Daily Worker cleanup. Expired sessions are rejected even before deletion. */
export async function purgeExpiredDeviceSessions() {
  await getDatabase().delete(authSessions).where(lte(authSessions.expiresAt, new Date()));
}
