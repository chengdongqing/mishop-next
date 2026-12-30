import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { NextRequest } from "next/server";
import { encode, decode } from "next-auth/jwt";
import Redis from "ioredis";
import { eq, sql } from "drizzle-orm";
import { getDatabase, closeDatabase } from "../../src/infrastructure/database";
import { users, authSessions } from "../../src/lib/schema";
import {
  createTrackedSession,
  validateTrackedSession,
  revokeTrackedSession,
  revokeSignedSession,
  rotateTrackedSession,
  migrateLegacyTrackedSession,
  listTrackedSessions,
} from "../../src/modules/auth/device-sessions";
import {
  authMutation,
  lookupSession,
  fillSession,
  closeAuthCache,
  SESSION_IDLE_MS,
  SESSION_MAX_AGE,
} from "../../src/modules/auth/session-cache";
const dbURL = new URL(process.env.DATABASE_URL ?? ""),
  rURL = new URL(process.env.REDIS_URL ?? "");
if (
  process.env.MISHOP_AUTH_CACHE_FIXTURE !== "1" ||
  dbURL.hostname !== "127.0.0.1" ||
  dbURL.pathname !== "/mishop_test" ||
  dbURL.port === "3306" ||
  rURL.hostname !== "127.0.0.1" ||
  rURL.port === "6379"
)
  throw Error("disposable fixture only");
const db = getDatabase();
const redis = new Redis(rURL.href, {
  maxRetriesPerRequest: 1,
  connectTimeout: 1500,
  commandTimeout: 2000,
});
redis.on("error", () => {});
const phase = process.argv[2] ?? "pre";
const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, 1));
assert.equal(owner.email, "auth-cache-fixture@example.test");
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
try {
  if (phase === "post") {
    const saved = JSON.parse(await readFile(process.env.AUTH_FIXTURE_STATE!, "utf8"));
    const info = await redis.info("server");
    assert(!info.includes(`run_id:${saved.epoch}`));
    const oldKeys = await redis.keys(`mishop:auth:v3:${saved.namespace}:${saved.epoch}:*`);
    assert(oldKeys.length > 0, "must restore old persisted auth cache snapshot");
    assert.equal(await validateTrackedSession(saved.uid, 1, saved.revoked), false);
    assert.equal(await validateTrackedSession(saved.uid, 1, saved.live), true);
    console.log(
      "Redis restart restored stale persisted keys under old run_id; revoked JWT rejected and surviving device recovered from MySQL",
    );
    process.exitCode = 0;
  } else {
    const [a] = await db.insert(users).values({ name: "CACHE_FIXTURE_A" }).$returningId();
    const [b] = await db.insert(users).values({ name: "CACHE_FIXTURE_B" }).$returningId();
    const sid = await createTrackedSession(a.id, 1, "password"),
      other = await createTrackedSession(a.id, 1, "email-code"),
      foreign = await createTrackedSession(b.id, 1, "password");
    assert(sid && other && foreign);
    const warm = await lookupSession(a.id, 1, sid);
    assert(warm.status === "hit");
    const jwt = await encode({
      token: { sub: String(a.id), sessionVersion: 1, sid },
      secret: process.env.AUTH_SECRET!,
      salt: "authjs.session-token",
      maxAge: SESSION_MAX_AGE,
    });
    const { handlers } = await import("../../src/auth");
    const pool = db.$client as unknown as Record<string, unknown>;
    let sqlCalls = 0,
      redisCalls = 0;
    const originals = new Map<string, (...args: unknown[]) => unknown>();
    for (const method of ["query", "execute", "getConnection"]) {
      const fn = pool[method];
      if (typeof fn !== "function") continue;
      originals.set(method, fn as (...args: unknown[]) => unknown);
      pool[method] = function (this: unknown, ...args: unknown[]) {
        sqlCalls++;
        return fn.apply(this, args);
      };
    }
    const client = warm.keys.c.redis;
    const oldEval = client.eval;
    client.eval = ((...args: Parameters<typeof oldEval>) => {
      redisCalls++;
      return oldEval.apply(client, args);
    }) as typeof oldEval;
    const started = performance.now();
    const checks = await Promise.all(
      Array.from({ length: 100 }, async () => {
        const response = await handlers.GET(
          new NextRequest(process.env.AUTH_URL + "/api/auth/session", {
            headers: { cookie: `authjs.session-token=${jwt}` },
          }),
        );
        const body = await response.json();
        return body.user?.id === String(a.id) && body.sessionId === sid;
      }),
    );
    assert(checks.every(Boolean));
    assert.equal(sqlCalls, 0);
    assert.equal(redisCalls, 100);
    console.log(
      `100 actual Auth.js session requests: 100 Redis Lua checks, 0 SQL, ${Math.round(performance.now() - started)} ms (local fixture)`,
    );
    for (const [method, fn] of originals) pool[method] = fn;
    client.eval = oldEval;
    const old = new Date(Date.now() - 360000);
    await db.update(authSessions).set({ lastActivityAt: old }).where(eq(authSessions.id, sid));
    await redis.hset(warm.keys.sid(sid), "p", old.getTime(), "l", old.getTime());
    sqlCalls = 0;
    for (const [method, fn] of originals)
      pool[method] = function (this: unknown, ...args: unknown[]) {
        sqlCalls++;
        return fn.apply(this, args);
      };
    assert(
      (
        await Promise.all(Array.from({ length: 100 }, () => validateTrackedSession(a.id, 1, sid)))
      ).every(Boolean),
    );
    assert.equal(sqlCalls, 1, "one elected timestamp persistence");
    for (const [method, fn] of originals) pool[method] = fn;
    const [touched] = await db.select().from(authSessions).where(eq(authSessions.id, sid));
    assert(touched.lastActivityAt.getTime() > old.getTime());
    console.log("100 concurrent touches at five-minute boundary: exactly one MySQL write");
    // One stale cold result cannot fill after a device revocation.
    await redis.del(warm.keys.sid(sid));
    const stale = await lookupSession(a.id, 1, sid);
    assert(stale.status === "miss");
    assert.equal(await revokeTrackedSession(a.id, 1, sid), true);
    assert.equal(
      await fillSession(
        stale.keys,
        sid,
        stale.fence,
        1,
        touched.expiresAt.getTime(),
        touched.lastActivityAt.getTime(),
      ),
      false,
    );
    assert.equal(await validateTrackedSession(a.id, 1, sid), false);
    assert.equal(await validateTrackedSession(a.id, 1, other), true);
    // Lose a pending Redis fence while the DB row writer lock remains held. The new generation
    // must block on the user row, then see the committed new version, not cache old credentials.
    const active = await lookupSession(a.id, 1, other);
    assert(active.status === "hit");
    let during: Promise<boolean> | undefined;
    await authMutation(db, async (tx, fence) => {
      await fence(a.id);
      assert.equal(await validateTrackedSession(a.id, 1, other), false);
      await redis.del(active.keys.gate);
      during = validateTrackedSession(a.id, 1, other);
      await delay(60);
      await tx
        .update(users)
        .set({ sessionVersion: sql`${users.sessionVersion}+1` })
        .where(eq(users.id, a.id));
    });
    assert.equal(await during, false);
    assert.equal(await validateTrackedSession(a.id, 1, other), false);
    assert.equal(await rotateTrackedSession(a.id, other, 1, 2), true);
    assert.equal(await validateTrackedSession(a.id, 2, other), true);
    assert.equal(await validateTrackedSession(b.id, 1, foreign), true);
    console.log(
      "single-device revoke, concurrent stale fill, lost pending fence and trusted rotation verified",
    );
    // Rollback after barrier is safe and does not permanently revoke existing credentials.
    await assert.rejects(() =>
      authMutation(db, async (_tx, fence) => {
        await fence(b.id);
        throw Error("fixture rollback");
      }),
    );
    assert.equal(await validateTrackedSession(b.id, 1, foreign), true);
    // Idle and absolute expiration in hot Redis, not merely Redis TTL or database cleanup.
    const idle = await createTrackedSession(b.id, 1, "password"),
      absolute = await createTrackedSession(b.id, 1, "password");
    assert(idle && absolute);
    const idleWarm = await lookupSession(b.id, 1, idle),
      absWarm = await lookupSession(b.id, 1, absolute);
    assert(idleWarm.status === "hit" && absWarm.status === "hit");
    await redis.hset(idleWarm.keys.sid(idle), "l", Date.now() - SESSION_IDLE_MS - 1000);
    await redis.hset(absWarm.keys.sid(absolute), "a", Date.now() - 1000);
    assert.equal(await validateTrackedSession(b.id, 1, idle), false);
    assert.equal(await validateTrackedSession(b.id, 1, absolute), false);
    await db
      .update(authSessions)
      .set({ lastActivityAt: new Date(Date.now() - SESSION_IDLE_MS - 1000) })
      .where(eq(authSessions.id, idle));
    await db
      .update(authSessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(authSessions.id, absolute));
    await redis.del(idleWarm.keys.gate);
    assert.equal(await validateTrackedSession(b.id, 1, idle), false);
    assert.equal(await validateTrackedSession(b.id, 1, absolute), false);
    assert(
      !(await listTrackedSessions(b.id, 1)).rows.some(
        (row) => row.id === idle || row.id === absolute,
      ),
    );
    console.log("idle 7d and absolute 30d hot/cold expiry, device list, rollback verified");
    const legacy = {
      jti: randomUUID(),
      iat: Math.floor(Date.now() / 1000) - 60,
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    process.env.AUTH_LEGACY_SESSION_UNTIL = new Date(Date.now() + 60000).toISOString();
    const legacySid = await migrateLegacyTrackedSession(b.id, 1, legacy);
    assert(legacySid);
    assert.equal(await migrateLegacyTrackedSession(b.id, 1, legacy), legacySid);
    const [legacyRow] = await db.select().from(authSessions).where(eq(authSessions.id, legacySid));
    assert(legacyRow.expiresAt.getTime() <= legacy.exp * 1000);
    assert.equal(await revokeSignedSession(b.id, 1, legacy), true);
    assert.equal(await migrateLegacyTrackedSession(b.id, 1, legacy), null);
    const another = { ...legacy, jti: randomUUID() };
    assert.equal(await revokeSignedSession(b.id, 1, another), true);
    assert.equal(await migrateLegacyTrackedSession(b.id, 1, another), null);
    delete process.env.AUTH_LEGACY_SESSION_UNTIL;
    assert.equal(
      await migrateLegacyTrackedSession(b.id, 1, { ...legacy, jti: randomUUID() }),
      null,
    );
    console.log(
      "legacy signed claim deterministic migration, bounded signed expiry, revoke tombstone and opt-in window verified",
    );
    // Exercise actual Auth.js rotation: re-encoding changes jti but persists migrated SID.
    process.env.AUTH_LEGACY_SESSION_UNTIL = new Date(Date.now() + 60000).toISOString();
    const oldJwt = await encode({
      token: { sub: String(b.id), sessionVersion: 1 },
      secret: process.env.AUTH_SECRET!,
      salt: "authjs.session-token",
      maxAge: 3600,
    });
    const oldClaims = await decode({
      token: oldJwt,
      secret: process.env.AUTH_SECRET!,
      salt: "authjs.session-token",
    });
    const getSession = async (raw: string) =>
      handlers.GET(
        new NextRequest(process.env.AUTH_URL + "/api/auth/session", {
          headers: { cookie: `authjs.session-token=${raw}` },
        }),
      );
    const firstLegacy = await getSession(oldJwt),
      firstData = await firstLegacy.json();
    assert(firstData.sessionId);
    const recoded = firstLegacy.headers
      .getSetCookie()
      .find((c) => c.startsWith("authjs.session-token="))
      ?.split(";")[0]
      .split("=")[1];
    assert(recoded);
    const newClaims = await decode({
      token: recoded,
      secret: process.env.AUTH_SECRET!,
      salt: "authjs.session-token",
    });
    assert.notEqual(newClaims?.jti, oldClaims?.jti);
    assert.equal(newClaims?.sid, firstData.sessionId);
    assert.equal((await (await getSession(oldJwt)).json()).sessionId, firstData.sessionId);
    const { POST } = await import("../../src/app/api/auth/[...nextauth]/route");
    const csrfResponse = await handlers.GET(
      new NextRequest(process.env.AUTH_URL + "/api/auth/csrf"),
    );
    const csrf = await csrfResponse.json();
    const csrfCookie = csrfResponse.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const postLogout = (raw: string) =>
      POST(
        new NextRequest(process.env.AUTH_URL + "/api/auth/signout", {
          method: "POST",
          headers: {
            cookie: csrfCookie + `; authjs.session-token=${raw}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ csrfToken: csrf.csrfToken }),
        }),
      );
    const logout = await postLogout(oldJwt);
    assert([200, 302, 303].includes(logout.status));
    assert.equal(await (await getSession(oldJwt)).json(), null);
    assert.equal(await (await getSession(recoded)).json(), null);
    delete process.env.AUTH_LEGACY_SESSION_UNTIL;
    console.log(
      "Actual Auth.js old-JWT jti re-encoding retains same SID; CSRF-protected logout invalidates both original and rotated cookie",
    );
    // Redis connection loss denies authentication and does not falsely report revocation.
    await closeAuthCache();
    process.env.REDIS_URL = "redis://127.0.0.1:9";
    assert.equal(await validateTrackedSession(b.id, 1, foreign), false);
    assert.equal(await revokeSignedSession(b.id, 1, { sid: foreign }), false);
    const foreignJwt = await encode({
      token: { sub: String(b.id), sessionVersion: 1, sid: foreign },
      secret: process.env.AUTH_SECRET!,
      salt: "authjs.session-token",
      maxAge: 3600,
    });
    const failedLogout = await postLogout(foreignJwt);
    assert.equal(failedLogout.status, 503);
    assert.equal(failedLogout.headers.getSetCookie().length, 0);
    await closeAuthCache();
    process.env.REDIS_URL = rURL.href;
    assert.equal(await validateTrackedSession(b.id, 1, foreign), true);
    console.log("Redis outage refuses auth/revoke; recovery reads authority");
    const oldSid = await createTrackedSession(b.id, 1, "password"),
      keepSid = await createTrackedSession(b.id, 1, "password");
    assert(oldSid && keepSid);
    const state = await lookupSession(b.id, 1, oldSid);
    assert(state.status === "hit");
    await redis.save(); // deliberately preserve a stale, pre-revocation cache snapshot in fixture RDB.
    assert.equal(await revokeTrackedSession(b.id, 1, oldSid), true);
    await writeFile(
      process.env.AUTH_FIXTURE_STATE!,
      JSON.stringify({
        uid: b.id,
        revoked: oldSid,
        live: keepSid,
        epoch: state.keys.epoch,
        namespace: state.keys.namespace,
      }),
      { mode: 0o600 },
    );
  }
} finally {
  redis.disconnect();
  await closeAuthCache();
  await closeDatabase();
}
