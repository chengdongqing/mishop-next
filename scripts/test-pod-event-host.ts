/**
 * Test-only tiny HTTP adapter around actual MiShop host claim/callback routes.
 * Requires a fresh disposable local MySQL database and synthetic POD fixture.
 * No production API or Next server, no real payment/order.
 */
import { createServer } from "node:http";
import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute } from "node:path";
import { sql } from "drizzle-orm";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { PaymentMethod } from "@/enums/order";
import { snapshotIdentity } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import { claimRequest, callbackRequest } from "@/modules/pod/order-events/http";
import {
  claimPath,
  callbackPath,
  eventConfig,
  eventSchema,
  digest,
} from "@/modules/pod/order-events/protocol";
import { confirmIsolatedPodPayment } from "@/modules/pod/order-events/fixture-transition";

async function main() {
  const args = process.argv.slice(2);
  if (
    process.env.MISHOP_POD_CROSS_TEST !== "1" ||
    process.env.MISHOP_POD_EVENT_DB_TEST !== "1" ||
    args.length !== 2 ||
    args[0] !== "--event" ||
    !isAbsolute(args[1]) ||
    basename(args[1]) !== "event.json" ||
    !basename(dirname(args[1])).startsWith("pod-print-browser-data-")
  )
    throw Error("disposable synthetic fixture only");
  const path = args[1],
    file = await lstat(path);
  if (!file.isFile() || file.size > 64 * 1024 || (await realpath(path)) !== path)
    throw Error("invalid fixture file");
  const raw = process.env.EMPTY_CHECKOUT_DATABASE_URL;
  if (!raw || raw !== process.env.DATABASE_URL) throw Error("disposable schema-ready DB required");
  const url = new URL(raw);
  if (
    url.protocol !== "mysql:" ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== "/mishop_test" ||
    !url.port
  )
    throw Error("disposable local DB required");
  const config = eventConfig();
  if (!config) throw Error("event fixture config unavailable");
  const incoming = eventSchema.parse(JSON.parse(await readFile(path, "utf8")));
  const db = getDatabase();
  const [tables] = await db.execute(sql.raw("SHOW TABLES"));
  if (!Array.isArray(tables) || tables.length !== 0) throw Error("fixture DB must be empty");
  for (const ddl of [
    "CREATE TABLE orders(id INT PRIMARY KEY,status VARCHAR(32),payment_method VARCHAR(32),payment_time TIMESTAMP NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE order_events(id INT PRIMARY KEY,order_id INT UNIQUE,payment_at TIMESTAMP NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE order_items(id INT PRIMARY KEY,order_id INT,product_id INT,sku_id INT,quantity INT,line_key VARCHAR(64) NOT NULL,customization JSON NULL)",
  ])
    await db.execute(sql.raw(ddl));
  const migration = await readFile(
    new URL("../migrations/026-pod-order-event-outbox.sql", import.meta.url),
    "utf8",
  );
  for (const ddl of migration
    .split("\n")
    .filter((s) => !s.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean))
    await db.execute(sql.raw(ddl));
  const snapshot: CustomizationSnapshot = {
    version: 1,
    campaignId: incoming.campaignId,
    podProductId: incoming.podProductId,
    designRevision: incoming.designRevision,
    selections: {},
    display: [],
    production: {
      kind: "native-buyer-reference",
      status: "validated-preview",
      checkoutAllowed: false,
      hostProductId: incoming.hostProductId,
      hostSkuId: incoming.hostSkuId,
      customizationId: incoming.customizationId,
      selectionDigest: incoming.selectionDigest,
      snapshotDigest: incoming.snapshotDigest,
    },
  };
  await db.execute(
    sql`INSERT INTO orders (id,status) VALUES (${incoming.orderId},'pending_payment')`,
  );
  await db.execute(sql`INSERT INTO order_events (id,order_id) VALUES (1,${incoming.orderId})`);
  await db.execute(
    sql`INSERT INTO order_items (id,order_id,product_id,sku_id,quantity,line_key,customization) VALUES (${incoming.orderItemId},${incoming.orderId},${incoming.hostProductId},${incoming.hostSkuId},${incoming.quantity},${digest(snapshotIdentity(snapshot))},${JSON.stringify(snapshot)})`,
  );
  // Temporarily enable only the synthetic guarded transaction function. HTTP
  // handler below runs development mode and has no payment route at all.
  const env = process.env as Record<string, string | undefined>;
  const mode = env.NODE_ENV;
  env.NODE_ENV = "test";
  try {
    if (!(await confirmIsolatedPodPayment(db, incoming.orderId, PaymentMethod.ALIPAY)))
      throw Error("fixture staging failed");
  } finally {
    env.NODE_ENV = mode;
  }
  const [staged] = await db.execute(
    sql`SELECT event_id eventId FROM pod_order_outbox WHERE order_item_id=${incoming.orderItemId}`,
  );
  const eventId = (staged as unknown as { eventId: string }[])[0]?.eventId;
  if (!eventId) throw Error("fixture event absent");
  const server = createServer(async (req, res) => {
    try {
      if (
        req.url === "/__test-proof" &&
        req.method === "GET" &&
        req.headers["x-fixture-key"] === config.secret
      ) {
        const [states] = await db.execute(
          sql`SELECT payload,delivery_state deliveryState,production_state productionState,sequence,outputs,attempts FROM pod_order_outbox WHERE event_id=${eventId}`,
        );
        const [callbacks] = await db.execute(
          sql`SELECT sequence,payload FROM pod_order_callbacks WHERE event_id=${eventId} ORDER BY sequence`,
        );
        const [orderState] = await db.execute(
          sql`SELECT status FROM orders WHERE id=${incoming.orderId}`,
        );
        res
          .writeHead(200, { "content-type": "application/json", "cache-control": "no-store" })
          .end(JSON.stringify({ eventId, states, callbacks, orderState }));
        return;
      }
      if (req.method !== "POST" || (req.url !== claimPath && req.url !== callbackPath)) {
        res.writeHead(404).end();
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      for await (const chunk of req) {
        const b = Buffer.from(chunk);
        total += b.length;
        if (total > 64 * 1024) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(b);
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers))
        if (typeof value === "string") headers.set(key, value);
      const request = new Request(config.hostOrigin + req.url, {
        method: "POST",
        headers,
        body: Buffer.concat(chunks),
      });
      const response = await (req.url === claimPath
        ? claimRequest(request)
        : callbackRequest(request));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch {
      res.writeHead(503).end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(new URL(config.hostOrigin).port), "127.0.0.1", resolve);
  });
  console.log(JSON.stringify({ ready: true, eventId }));
  const stop = () => {
    server.close();
    server.closeAllConnections();
    void closeDatabase().finally(() => process.exit(0));
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
main().catch(async () => {
  console.error("Synthetic host fixture failed.");
  await closeDatabase().catch(() => {});
  process.exitCode = 1;
});
