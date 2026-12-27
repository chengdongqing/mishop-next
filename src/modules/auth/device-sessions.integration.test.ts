import { expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { authMutation, closeAuthCache } from "./session-cache";
import { users, authSessions } from "@/lib/schema";
import {
  createTrackedSession,
  listTrackedSessions,
  validateTrackedSession,
  revokeTrackedSession,
  rotateTrackedSession,
  purgeExpiredDeviceSessions,
} from "./device-sessions";
it.skipIf(process.env.MISHOP_AUTH_FIXTURE !== "1")(
  "disposable DB session IDs, identity ownership, revocation, expiry, bounded activity and trusted rotation",
  async () => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    if (url.hostname !== "127.0.0.1" || url.port === "3306" || url.pathname !== "/mishop_test")
      throw Error("only isolated test");
    const redis = new URL(process.env.TEST_REDIS_URL!);
    if (redis.hostname !== "127.0.0.1" || redis.port === "6379") throw Error("only isolated Redis");
    vi.stubEnv("REDIS_URL", redis.toString());
    vi.stubEnv("DATABASE_URL", url.toString());
    try {
      const db = getDatabase();
      const [a] = await db.insert(users).values({ name: "Synthetic device A" }).$returningId();
      const [b] = await db.insert(users).values({ name: "Synthetic device B" }).$returningId();
      const [first, second] = await Promise.all([
        createTrackedSession(a.id, 1, "password", { osFamily: "Android", browserFamily: "Chrome" }),
        createTrackedSession(a.id, 1, "github", { osFamily: "macOS", browserFamily: "Safari" }),
      ]);
      const foreign = await createTrackedSession(b.id, 1, "password");
      expect(first).toMatch(/^[a-f0-9]{64}$/);
      expect(second).not.toBe(first);
      if (!first || !second || !foreign) throw new Error("Fixture sessions were not created");
      expect(await createTrackedSession(a.id, 999, "password")).toBeNull();
      expect(await validateTrackedSession(a.id, 1, first)).toBe(true);
      expect(await validateTrackedSession(b.id, 1, first)).toBe(false);
      expect(await revokeTrackedSession(b.id, 1, first)).toBe(false);
      expect(await revokeTrackedSession(a.id, 99, first)).toBe(false);
      const sessionIds = (await listTrackedSessions(a.id, 1)).rows.map((row) => row.id);
      expect(sessionIds).toHaveLength(2);
      expect(sessionIds).toEqual(expect.arrayContaining([first, second]));
      const old = new Date(Date.now() - 600000);
      await authMutation(db, async (tx, fence) => {
        await fence(a.id);
        await tx
          .update(authSessions)
          .set({ lastActivityAt: old })
          .where(eq(authSessions.id, first));
      });
      expect(await validateTrackedSession(a.id, 1, first)).toBe(true);
      const [touched] = await db.select().from(authSessions).where(eq(authSessions.id, first));
      expect(touched.lastActivityAt.getTime()).toBeGreaterThan(old.getTime());
      expect(await validateTrackedSession(a.id, 1, first)).toBe(true);
      const [again] = await db.select().from(authSessions).where(eq(authSessions.id, first));
      expect(again.lastActivityAt.getTime()).toBe(touched.lastActivityAt.getTime());
      const revokes = await Promise.all([
        revokeTrackedSession(a.id, 1, second),
        revokeTrackedSession(a.id, 1, second),
      ]);
      expect(revokes).toEqual(expect.arrayContaining([false, true]));
      expect(await validateTrackedSession(a.id, 1, second)).toBe(false);
      await authMutation(db, async (tx, fence) => {
        await fence(a.id);
        await tx.update(users).set({ sessionVersion: 2 }).where(eq(users.id, a.id));
      });
      expect(await validateTrackedSession(a.id, 1, first)).toBe(false);
      expect(await rotateTrackedSession(b.id, first, 1, 2)).toBe(false);
      expect(await rotateTrackedSession(a.id, first, 1, 2)).toBe(true);
      expect(await validateTrackedSession(a.id, 2, first)).toBe(true);
      expect(await validateTrackedSession(a.id, 1, first)).toBe(false);
      await authMutation(db, async (tx, fence) => {
        await fence(a.id);
        await tx
          .update(authSessions)
          .set({ expiresAt: new Date(Date.now() - 1000) })
          .where(eq(authSessions.id, first));
      });
      expect(await validateTrackedSession(a.id, 2, first)).toBe(false);
      expect((await listTrackedSessions(a.id, 2)).rows).toEqual([]);
      await purgeExpiredDeviceSessions();
      expect(await db.select().from(authSessions).where(eq(authSessions.id, first))).toEqual([]);
      expect(await validateTrackedSession(b.id, 1, foreign)).toBe(true);
      await authMutation(db, async (tx, fence) => {
        await fence(b.id);
        await tx.update(users).set({ enabled: false }).where(eq(users.id, b.id));
      });
      expect(await validateTrackedSession(b.id, 1, foreign)).toBe(false);
    } finally {
      await closeAuthCache();
      await closeDatabase();
      vi.unstubAllEnvs();
    }
  },
);
