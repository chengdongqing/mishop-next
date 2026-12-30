// Isolated transport fixture. Never target a real Redis/deployment.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Redis from "ioredis";
import { io } from "socket.io-client";
const origin = process.env.AUTH_URL;
const redis = process.env.REDIS_URL;
const schema = new URL(process.env.DATABASE_URL).pathname.slice(1);
const namespace = process.env.AUTH_CACHE_NAMESPACE;
if (
  !origin?.startsWith("http://127.0.0.1:") ||
  !redis?.startsWith("redis://127.0.0.1:") ||
  schema !== "mishop_realtime_fixture" ||
  !namespace?.startsWith("realtime-transport-fixture")
)
  throw Error("Expected explicit isolated loopback fixture");
const identity = JSON.stringify(["deployment", namespace, schema]);
const prefix =
  "mishop:realtime:v1:" + crypto.createHash("sha256").update(identity).digest("hex").slice(0, 32);
const r = new Redis(redis);
const sockets = [];
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function ticket(value) {
  const token = crypto.randomBytes(32).toString("base64url");
  await r.set(prefix + ":ticket:" + token, JSON.stringify({ origin, ...value }), "EX", 20);
  return token;
}
async function connect(token, source = origin, expected = true, endpoint = origin) {
  const socket = io(endpoint, {
    transports: ["websocket"],
    path: "/socket.io",
    addTrailingSlash: false,
    extraHeaders: { Origin: source },
    auth: { ticket: token },
    reconnection: false,
    timeout: 5000,
  });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("connection timed out")), 8000);
    socket.once("connect", () => {
      clearTimeout(timer);
      if (expected) resolve(socket);
      else reject(Error("unexpected authorized connection"));
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      if (expected) reject(Error(`Connection rejected: ${error.message}`));
      else resolve(null);
    });
  });
}
try {
  const res = await fetch(origin + "/api/realtime/ticket", {
    method: "POST",
    headers: { Origin: origin, "Sec-Fetch-Site": "same-origin" },
  });
  assert.equal(res.status, 200, "guest ticket route");
  const grant = await res.json();
  assert.equal(
    (
      await fetch(origin + "/api/realtime/ticket", {
        method: "POST",
        headers: { Origin: "http://evil.invalid", "Sec-Fetch-Site": "cross-site" },
      })
    ).status,
    403,
  );
  const guest = await connect(grant.ticket);
  assert.equal(guest.io.engine.transport.name, "websocket");
  await connect(grant.ticket, origin, false);
  await connect(await ticket({ topics: ["storefront"] }), "http://evil.invalid", false);
  const admin = await connect(
    await ticket({ topics: ["storefront", "overview", "payment"], userId: 11, epoch: "0" }),
  );
  const owner = await connect(
    await ticket({ topics: ["storefront", "payment"], userId: 12, epoch: "0" }),
  );
  const received = [[], [], []];
  [guest, admin, owner].forEach((socket, i) =>
    socket.on("invalidate", (value) => received[i].push(value)),
  );
  await r.publish(prefix + ":signal", JSON.stringify({ topic: "storefront" }));
  await r.publish(prefix + ":signal", JSON.stringify({ topic: "overview" }));
  await r.publish(prefix + ":signal", JSON.stringify({ topic: "payment", userId: 12 }));
  await r.publish(prefix + ":signal", JSON.stringify({ topic: "payment", userId: 12, amount: 99 }));
  await delay(400);
  assert.deepEqual(received, [
    ["storefront"],
    ["storefront", "overview"],
    ["storefront", "payment"],
  ]);
  const old = await ticket({ topics: ["storefront", "payment"], userId: 12, epoch: "0" });
  await r
    .multi()
    .set(prefix + ":epoch:12", "revoked", "EX", 180)
    .publish(prefix + ":signal", JSON.stringify({ topic: "session", userId: 12 }))
    .exec();
  await delay(400);
  assert.equal(owner.connected, false);
  assert.equal(guest.connected, true);
  assert.equal(admin.connected, true);
  await connect(old, origin, false);
  console.log(
    "PASS Next websocket upgrade, guest route, strict origin, one-use tickets, room isolation, payload rejection and revocation.",
  );
} finally {
  sockets.forEach((socket) => socket.disconnect());
  r.disconnect();
}
