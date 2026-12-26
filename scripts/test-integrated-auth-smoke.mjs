import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { request } from "playwright-core";
import Redis from "ioredis";
const base = process.env.MISHOP_TEST_ORIGIN,
  dburl = new URL(process.env.DATABASE_URL || ""),
  rurl = new URL(process.env.REDIS_URL || "");
assert.equal(process.env.MISHOP_INTEGRATED_FIXTURE, "1");
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base || ""));
assert.equal(dburl.hostname, "127.0.0.1");
assert.equal(dburl.pathname, "/mishop_test");
assert.notEqual(dburl.port, "3306");
assert.equal(rurl.hostname, "127.0.0.1");
assert.notEqual(rurl.port, "6379");
const redis = new Redis(rurl.toString(), { maxRetriesPerRequest: 1, commandTimeout: 2000 });
redis.on("error", () => {});
const ctx = await request.newContext({ baseURL: base });
try {
  const { csrfToken } = await (await ctx.get("/api/auth/csrf")).json();
  await ctx.post("/api/auth/callback/password", {
    form: {
      csrfToken,
      identifier: "owner@example.invalid",
      password: "FixturePwd12345",
      agreed: "1",
    },
    maxRedirects: 0,
  });
  const auth = await (await ctx.get("/api/auth/session")).json();
  assert.equal(auth.user.id, "1");
  assert.match(auth.sessionId, /^[a-f0-9]{64}$/);
  const namespace = createHash("sha256")
    .update(JSON.stringify(["database", "loopback", dburl.port, "mishop_test"]))
    .digest("hex");
  const epoch = /^run_id:([a-f0-9]{40})\r?$/m.exec(await redis.info("server"))?.[1];
  assert(epoch);
  const prefix = "mishop:auth:v3:" + namespace + ":" + epoch + ":{" + namespace + ":1}:";
  const key = prefix + "sid:" + auth.sessionId;
  assert.equal(await redis.exists(key), 1);
  assert((await redis.pttl(key)) > 0);
  const fence = await redis.get(prefix + "fence");
  assert.equal(await redis.hget(key, "g"), fence);
  const foreign = createHash("sha256")
    .update(JSON.stringify(["database", "loopback", dburl.port, "another_test_db"]))
    .digest("hex");
  const wrong =
    "mishop:auth:v3:" + foreign + ":" + epoch + ":{" + foreign + ":1}:sid:" + auth.sessionId;
  assert.equal(await redis.exists(wrong), 0);
  const checks = await Promise.all(
    Array.from({ length: 5 }, () => ctx.get("/api/auth/session").then((r) => r.json())),
  );
  assert(checks.every((x) => x.user?.id === "1" && x.sessionId === auth.sessionId));
  console.log(
    "Integrated Redis auth: real sign-in registered exactly one session in isolated DB namespace; current fence, TTL, foreign namespace absence and warm requests verified.",
  );
} finally {
  await ctx.dispose();
  await redis.quit();
}
