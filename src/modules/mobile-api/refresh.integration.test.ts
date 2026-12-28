import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { it, expect, vi } from "vite-plus/test";
import { baselineStatements } from "@/tests/schema-fixture";
import { closeRedis } from "@/infrastructure/redis";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import {
  createTrackedSession,
  validateTrackedSession,
  revokeTrackedSession,
} from "@/modules/auth/device-sessions";
import { closeAuthCache } from "@/modules/auth/session-cache";
import { consumeRefresh, issueRefresh } from "./refresh";

it.skipIf(!process.env.TEST_MOBILE_SESSION_DATABASE_URL)(
  "rotates once under contention, fences replay and honors account and device lifetime",
  async () => {
    const url = new URL(process.env.TEST_MOBILE_SESSION_DATABASE_URL!);
    const redis = new URL(process.env.TEST_REDIS_URL!);
    if (
      url.hostname !== "127.0.0.1" ||
      !url.port ||
      url.port === "3306" ||
      url.pathname !== "/mishop_session_test" ||
      redis.hostname !== "127.0.0.1" ||
      !redis.port ||
      redis.port === "6379"
    )
      throw Error("Requires disposable session fixtures");
    vi.stubEnv("DATABASE_URL", url.href);
    vi.stubEnv("REDIS_URL", redis.href);
    vi.stubEnv("AUTH_CACHE_NAMESPACE", randomUUID());
    try {
      const pool = getDatabase().$client;
      expect((await pool.query("SHOW TABLES"))[0]).toEqual([]);
      for (const ddl of baselineStatements("users", "auth_sessions")) await pool.query(ddl);
      await pool.query(await readFile("migrations/001-mobile-refresh.sql", "utf8"));
      await pool.query("INSERT INTO users(id) VALUES (1),(2)");
      async function login(userId = 1) {
        const sid = await createTrackedSession(userId, 1, "password");
        if (!sid) throw Error("Session was not created");
        const { refreshToken } = await issueRefresh(
          { userId, version: 1, sessionId: sid },
          "native",
        );
        expect(await validateTrackedSession(userId, 1, sid)).toBe(true);
        return { sid, refreshToken };
      }
      const a = await login(),
        b = await login(2),
        other = await login();
      const rotate = (raw: string) => consumeRefresh("native", raw, false);
      expect(await consumeRefresh("web", a.refreshToken, false)).toBeNull();
      const rows = (await pool.query("SELECT * FROM mobile_refresh_tokens"))[0];
      expect(JSON.stringify(rows)).not.toContain(a.refreshToken);
      const race = await Promise.all([rotate(a.refreshToken), rotate(a.refreshToken)]);
      const winner = race.find((r) => r && !r.revoked);
      expect(race.filter(Boolean)).toHaveLength(1);
      if (!winner || winner.revoked) throw Error("Rotation failed");
      expect(winner.refreshToken).not.toBe(a.refreshToken);
      expect(await rotate(winner.refreshToken)).toBeNull();
      expect(await validateTrackedSession(1, 1, a.sid)).toBe(false);
      expect(await validateTrackedSession(1, 1, other.sid)).toBe(true);
      expect(await revokeTrackedSession(1, 1, b.sid)).toBe(false);
      expect(await revokeTrackedSession(1, 1, other.sid)).toBe(true);
      expect(await rotate(other.refreshToken)).toBeNull();
      const out = await login();
      expect(await consumeRefresh("native", out.refreshToken, true)).toEqual({ revoked: true });
      expect(await validateTrackedSession(1, 1, out.sid)).toBe(false);
      for (const field of ["expires_at", "last_activity_at"]) {
        const expired = await login();
        await pool.query("UPDATE auth_sessions SET ??=DATE_SUB(NOW(), INTERVAL 8 DAY) WHERE id=?", [
          field,
          expired.sid,
        ]);
        expect(await rotate(expired.refreshToken)).toBeNull();
      }
      const changed = await login();
      await pool.query("UPDATE users SET session_version=2 WHERE id=1");
      expect(await rotate(changed.refreshToken)).toBeNull();
      const disabled = await login(2);
      await pool.query("UPDATE users SET enabled=0 WHERE id=2");
      expect(await rotate(disabled.refreshToken)).toBeNull();
      await pool.query("DELETE FROM users WHERE id=2");
      expect(await rotate(b.refreshToken)).toBeNull();
      expect(
        (await pool.query("SELECT * FROM mobile_refresh_tokens WHERE session_id=?", [b.sid]))[0],
      ).toEqual([]);
    } finally {
      closeRedis();
      await closeDatabase();
      await closeAuthCache();
      vi.unstubAllEnvs();
    }
  },
  20000,
);
