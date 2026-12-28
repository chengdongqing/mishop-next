import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, lte, ne, or } from "drizzle-orm";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import { authSessions, users } from "@/lib/schema";
import { safeDevice, type DeviceInfo } from "./device-info";
import {
  authMutation,
  authCacheAvailable,
  lookupSession,
  fillSession,
  acknowledgeTouch,
  peekSession,
  SESSION_MAX_AGE,
  SESSION_IDLE_MS,
  SESSION_TOUCH_MS,
} from "./session-cache";
export { SESSION_MAX_AGE };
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
async function lockUser(tx: Transaction, userId: number, mode: "share" | "update") {
  const [user] = await tx
    .select({ enabled: users.enabled, version: users.sessionVersion })
    .from(users)
    .where(eq(users.id, userId))
    .for(mode);
  return user;
}
const floorDate = (now = Date.now()) => new Date(Math.floor(now / 1000) * 1000);
// MySQL TIMESTAMP(0) can ROUND NOW() into the following second. A tombstone must already be expired.
const revokedDate = () => floorDate(Date.now() - 60_000);
const idleCutoff = (now: number) => new Date(now - SESSION_IDLE_MS);
const legacyCutoff = (now: number) => new Date(now - SESSION_MAX_AGE * 1000);
type LegacyClaims = { jti?: unknown; iat?: unknown; exp?: unknown };
/** Only called with Auth.js-decrypted, authenticated claims, never request-body values. */
export function legacyDevice(
  userId: number,
  version: number,
  token: LegacyClaims,
  now = Date.now(),
) {
  const deadline = Date.parse(process.env.AUTH_LEGACY_SESSION_UNTIL ?? "");
  if (
    !Number.isFinite(deadline) ||
    now >= deadline ||
    typeof token.jti !== "string" ||
    !token.jti ||
    token.jti.length > 128 ||
    typeof token.iat !== "number" ||
    typeof token.exp !== "number" ||
    !Number.isSafeInteger(token.iat) ||
    !Number.isSafeInteger(token.exp)
  )
    return null;
  const login = token.iat * 1000,
    expires = Math.min(token.exp * 1000, login + SESSION_MAX_AGE * 1000);
  if (login > now + 60_000 || login <= now - SESSION_IDLE_MS || expires <= now) return null;
  const id = createHash("sha256")
    .update(JSON.stringify(["legacy-session-v3", userId, version, token.jti]))
    .digest("hex");
  return { id, login, expires };
}
export async function createTrackedSession(
  userId: number,
  version: number,
  method: string,
  device?: DeviceInfo,
  sourceSessionId?: string,
) {
  if (sourceSessionId !== undefined && !sessionId(sourceSessionId)) return null;
  const id = randomBytes(32).toString("hex"),
    now = floorDate(),
    expiresAt = new Date(now.getTime() + SESSION_MAX_AGE * 1000);
  try {
    if (!(await authCacheAvailable())) return null;
    const created = await getDatabase().transaction(async (tx) => {
      const user = await lockUser(tx, userId, "update");
      if (!user?.enabled || user.version !== version) return false;
      // A device authorization must also have a current originating session
      // while holding the same user lock as revokeTrackedSession/authMutation.
      // A just-revoked source cannot mint a fresh independent session.
      if (sourceSessionId) {
        const [source] = await tx
          .select({ last: authSessions.lastActivityAt, expires: authSessions.expiresAt })
          .from(authSessions)
          .where(owned(sourceSessionId, userId, version))
          .for("share");
        if (
          !source ||
          source.expires.getTime() <= Date.now() ||
          source.last.getTime() <= Date.now() - SESSION_IDLE_MS
        )
          return false;
      }
      // Expired ordinary sessions and old versions cannot authenticate. Keep legacy tombstones
      // through their original signed lifetime, to prevent repeated migration after logout.
      await tx
        .delete(authSessions)
        .where(
          and(
            eq(authSessions.userId, userId),
            or(
              ne(authSessions.sessionVersion, version),
              and(ne(authSessions.loginMethod, "legacy"), lte(authSessions.expiresAt, now)),
            ),
          ),
        );
      await tx.insert(authSessions).values({
        id,
        userId,
        sessionVersion: version,
        loginMethod: [
          "password",
          "email-code",
          "github",
          "google",
          "wechat",
          "alipay",
          "qr-mobile",
          "oauth-handoff",
        ].includes(method)
          ? method
          : "unknown",
        ...safeDevice(device),
        loginAt: now,
        lastActivityAt: now,
        expiresAt,
      });
      return true;
    });
    return created && (await validateTrackedSession(userId, version, id)) ? id : null;
  } catch {
    console.warn("Login device registry unavailable");
    return null;
  }
}
type Refill = "filled" | "invalid" | "stale";
const pendingRefills = new Map<string, Promise<Refill>>();
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export async function validateTrackedSession(userId: number, version: number, id: string) {
  if (
    !sessionId(id) ||
    !Number.isSafeInteger(userId) ||
    userId < 1 ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    return false;
  try {
    // An unrelated device revoke may hold the account fence for a few milliseconds.
    // Wait briefly rather than interpreting a transient pending fence as permanent logout.
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt) await pause(10 * 2 ** (attempt - 1));
      let found = await lookupSession(userId, version, id);
      if (found.status === "blocked") continue;
      if (found.status === "expired") return false;
      if (found.status === "miss") {
        const miss = found,
          key = `${userId}:${version}:${id}:${miss.fence}`;
        let job = pendingRefills.get(key);
        if (!job) {
          if (pendingRefills.size >= 32) return false;
          job = getDatabase()
            .transaction(async (tx): Promise<Refill> => {
              const user = await lockUser(tx, userId, "share");
              if (!user?.enabled || user.version !== version) return "invalid";
              const [row] = await tx
                .select({ last: authSessions.lastActivityAt, absolute: authSessions.expiresAt })
                .from(authSessions)
                .where(owned(id, userId, version))
                .for("share");
              if (
                !row ||
                row.absolute.getTime() <= miss.now ||
                row.last.getTime() <= miss.now - SESSION_IDLE_MS
              )
                return "invalid";
              return (await fillSession(
                miss.keys,
                id,
                miss.fence,
                version,
                row.absolute.getTime(),
                row.last.getTime(),
              ))
                ? "filled"
                : "stale";
            })
            .finally(() => pendingRefills.delete(key));
          pendingRefills.set(key, job);
        }
        const result = await job;
        if (result === "invalid") return false;
        if (result === "stale") continue;
        found = await lookupSession(userId, version, id);
      }
      if (found.status === "hit") return true;
      if (found.status === "expired") return false;
      if (found.status !== "touch") continue;
      let persisted = false;
      try {
        const [result] = await getDatabase()
          .update(authSessions)
          .set({ lastActivityAt: floorDate(found.now) })
          .where(
            and(
              owned(id, userId, version),
              gt(authSessions.expiresAt, new Date(found.now)),
              lte(authSessions.lastActivityAt, new Date(found.now - SESSION_TOUCH_MS)),
            ),
          );
        persisted = result.affectedRows === 1;
      } catch {
        /* fail closed for this request */
      }
      const stillCurrent = await acknowledgeTouch(
        found.keys,
        id,
        found.fence,
        version,
        found.now,
        persisted,
      );
      if (!stillCurrent) continue;
      return persisted;
    }
    return false;
  } catch {
    return false;
  }
}
export async function migrateLegacyTrackedSession(
  userId: number,
  version: number,
  claims: LegacyClaims,
) {
  const legacy = legacyDevice(userId, version, claims);
  if (!legacy) return null;
  if (await validateTrackedSession(userId, version, legacy.id)) return legacy.id;
  try {
    if (!(await authCacheAvailable())) return null;
    const created = await getDatabase().transaction(async (tx) => {
      const user = await lockUser(tx, userId, "update");
      if (!user?.enabled || user.version !== version) return false;
      const [existing] = await tx
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(eq(authSessions.id, legacy.id))
        .for("update");
      if (existing) return true; // existing expired row is a durable tombstone, never upsert.
      await tx.insert(authSessions).values({
        id: legacy.id,
        userId,
        sessionVersion: version,
        loginMethod: "legacy",
        ...safeDevice(undefined),
        loginAt: new Date(legacy.login),
        lastActivityAt: floorDate(),
        expiresAt: new Date(legacy.expires),
      });
      return true;
    });
    return created && (await validateTrackedSession(userId, version, legacy.id)) ? legacy.id : null;
  } catch {
    return null;
  }
}
export async function rotateTrackedSession(
  userId: number,
  id: string,
  previousVersion: number,
  nextVersion: number,
) {
  try {
    return await authMutation(getDatabase(), async (tx, fence) => {
      const user = await lockUser(tx, userId, "update");
      if (!user?.enabled || user.version !== nextVersion) return false;
      const now = floorDate();
      const [current] = await tx
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(
          and(
            owned(id, userId, previousVersion),
            gt(authSessions.expiresAt, now),
            gt(authSessions.lastActivityAt, idleCutoff(now.getTime())),
          ),
        )
        .for("update");
      if (!current) return false;
      await fence(userId);
      const [result] = await tx
        .update(authSessions)
        .set({ sessionVersion: nextVersion, lastActivityAt: now })
        .where(owned(id, userId, previousVersion));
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
    return await authMutation(getDatabase(), async (tx, fence) => {
      const user = await lockUser(tx, userId, "update");
      if (!user?.enabled || user.version !== version) return false;
      const [row] = await tx
        .select({ method: authSessions.loginMethod, expiresAt: authSessions.expiresAt })
        .from(authSessions)
        .where(owned(id, userId, version))
        .for("update");
      if (!row || row.expiresAt.getTime() <= Date.now()) return false;
      await fence(userId);
      if (row.method === "legacy")
        await tx
          .update(authSessions)
          .set({ expiresAt: revokedDate() })
          .where(owned(id, userId, version));
      else await tx.delete(authSessions).where(owned(id, userId, version));
      return true;
    });
  } catch {
    return false;
  }
}
/** Sign-out is idempotent even after password change or previous device revocation. Unlike the
 * device manager, a legacy signed token without a row must leave a durable tombstone. */
export async function revokeSignedSession(
  userId: number,
  version: number,
  token: LegacyClaims & { sid?: unknown },
) {
  const sid = sessionId(token.sid),
    legacy = token.sid === undefined ? legacyDevice(userId, version, token) : null;
  if (!sid && !legacy) return true;
  const id = sid ?? legacy!.id;
  try {
    return await authMutation(getDatabase(), async (tx, fence) => {
      const user = await lockUser(tx, userId, "update");
      if (!user?.enabled || user.version !== version) return true;
      const [row] = await tx
        .select({ method: authSessions.loginMethod, expiresAt: authSessions.expiresAt })
        .from(authSessions)
        .where(owned(id, userId, version))
        .for("update");
      if (row && row.expiresAt.getTime() <= Date.now()) return true;
      if (!row && !legacy) return true;
      await fence(userId);
      if (row) {
        if (row.method === "legacy")
          await tx
            .update(authSessions)
            .set({ expiresAt: revokedDate() })
            .where(owned(id, userId, version));
        else await tx.delete(authSessions).where(owned(id, userId, version));
      } else if (legacy)
        await tx.insert(authSessions).values({
          id,
          userId,
          sessionVersion: version,
          loginMethod: "legacy",
          ...safeDevice(undefined),
          loginAt: new Date(legacy.login),
          lastActivityAt: floorDate(),
          expiresAt: revokedDate(),
        });
      return true;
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
    const resolved = await Promise.all(
      rows.map(async (row) => {
        const cached = await peekSession(userId, version, row.id);
        if (cached.status === "blocked") throw Error("Session registry busy");
        if (cached.status === "expired") return null;
        const last = cached.last ?? row.lastActivityAt.getTime();
        if (last <= Date.now() - SESSION_IDLE_MS) return null;
        return {
          ...row,
          loginAt: row.loginAt.toISOString(),
          lastActivityAt: new Date(last).toISOString(),
          expiresAt: new Date(
            Math.min(row.expiresAt.getTime(), last + SESSION_IDLE_MS),
          ).toISOString(),
        };
      }),
    );
    return {
      available: true as const,
      rows: resolved
        .filter((row) => row !== null)
        .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)),
    };
  } catch {
    return { available: false as const, rows: [] };
  }
}
/** Expiry is enforced in both Redis and MySQL before daily cleanup. Old legacy rows stay until
 * their original signed lifetime ends. Idle deletions use per-user security fences. */
export async function purgeExpiredDeviceSessions() {
  const db = getDatabase(),
    now = Date.now();
  await db
    .delete(authSessions)
    .where(
      or(
        and(ne(authSessions.loginMethod, "legacy"), lte(authSessions.expiresAt, new Date(now))),
        and(eq(authSessions.loginMethod, "legacy"), lte(authSessions.loginAt, legacyCutoff(now))),
      ),
    );
  const cutoff = new Date(now - SESSION_IDLE_MS - SESSION_TOUCH_MS);
  const candidates = await db
    .selectDistinct({ userId: authSessions.userId })
    .from(authSessions)
    .where(and(ne(authSessions.loginMethod, "legacy"), lte(authSessions.lastActivityAt, cutoff)))
    .limit(500);
  for (const { userId } of candidates) {
    await authMutation(db, async (tx, fence) => {
      await fence(userId);
      await tx
        .delete(authSessions)
        .where(
          and(
            eq(authSessions.userId, userId),
            ne(authSessions.loginMethod, "legacy"),
            lte(authSessions.lastActivityAt, cutoff),
          ),
        );
    });
  }
}
