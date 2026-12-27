import { baselineStatements } from "@/tests/schema-fixture";
import { expect, it } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { randomBytes } from "node:crypto";
import { PaymentMethod } from "@/enums/order";
import { confirmPaidTransaction } from "@/modules/orders/confirm-payment";
import { confirmIsolatedPodPayment } from "./fixture-transition";
import { claimPodEvent, applyProductionCallback } from "./repository";
import { digest, callbackSchema } from "./protocol";
import { snapshotIdentity } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
const nonce = () => randomBytes(24).toString("hex");
const time = () => Math.floor(Date.now() / 1000);
it.skipIf(!process.env.EMPTY_CHECKOUT_DATABASE_URL || process.env.MISHOP_POD_EVENT_DB_TEST !== "1")(
  "真实 MySQL 隔离：可信测试订单、租约重试、回调审计、历史快照不变",
  async () => {
    const url = new URL(process.env.EMPTY_CHECKOUT_DATABASE_URL!);
    if (
      url.protocol !== "mysql:" ||
      url.pathname !== "/mishop_test" ||
      !["127.0.0.1", "localhost"].includes(url.hostname)
    )
      throw Error("isolated migrated fixture required");
    const pool = mysql.createPool({ uri: url.href, multipleStatements: true, connectionLimit: 4 });
    try {
      expect((await pool.query("SHOW TABLES"))[0]).toEqual([]);
      await pool.query(`
      CREATE TABLE orders(id INT PRIMARY KEY,status VARCHAR(32),payment_method VARCHAR(32),payment_time TIMESTAMP NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE order_events(id INT PRIMARY KEY,order_id INT UNIQUE,payment_at TIMESTAMP NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE order_items(id INT PRIMARY KEY,order_id INT,product_id INT,sku_id INT,quantity INT,line_key VARCHAR(64) NOT NULL DEFAULT '',customization JSON NULL);
      INSERT INTO orders(id,status) VALUES(1,'pending_payment'),(2,'pending_payment'),(3,'pending_payment');
      INSERT INTO order_events(id,order_id) VALUES(1,1),(2,2),(3,3);
      INSERT INTO order_items(id,order_id,product_id,sku_id,quantity) VALUES(1,1,2,3,1);
    `);
      await pool.query(
        baselineStatements(
          "pod_order_outbox",
          "pod_order_callbacks",
          "pod_order_event_nonces",
        ).join(";\n"),
      );
      const make = (customizationId: string): CustomizationSnapshot => ({
        version: 1,
        campaignId: 4,
        podProductId: 5,
        designRevision: "d".repeat(64),
        selections: {},
        display: [],
        production: {
          kind: "native-buyer-reference",
          status: "validated-preview",
          checkoutAllowed: false,
          hostProductId: 2,
          hostSkuId: 3,
          customizationId,
          selectionDigest: "b".repeat(64),
          snapshotDigest: "c".repeat(64),
        },
      });
      for (const [id, order, snap] of [
        [2, 1, make("a".repeat(48))],
        [3, 1, make("b".repeat(48))],
        [4, 2, make("c".repeat(48))],
        [5, 3, { ...make("d".repeat(48)), production: { kind: "unverified" } }],
      ] as const) {
        await pool.query(
          "INSERT INTO order_items(id,order_id,product_id,sku_id,quantity,line_key,customization) VALUES(?,?,2,3,1,?,?)",
          [id, order, digest(snapshotIdentity(snap)), JSON.stringify(snap)],
        );
      }
      const before = (await pool.query("SELECT * FROM order_items ORDER BY id"))[0];
      const db = drizzle({ client: pool, schema, mode: "default" });
      // Existing unauthenticated demo callback cannot create production events.
      expect(await confirmPaidTransaction(db, 2, PaymentMethod.ALIPAY)).toBe(true);
      expect((await pool.query("SELECT COUNT(*) n FROM pod_order_outbox"))[0]).toEqual([{ n: 0 }]);
      await expect(confirmIsolatedPodPayment(db, 3, PaymentMethod.ALIPAY)).rejects.toThrow(
        "reference unavailable",
      );
      expect((await pool.query("SELECT status FROM orders WHERE id=3"))[0]).toEqual([
        { status: "pending_payment" },
      ]);
      expect((await pool.query("SELECT payment_at FROM order_events WHERE id=3"))[0]).toEqual([
        { payment_at: null },
      ]);
      const race = await Promise.all([
        confirmIsolatedPodPayment(db, 1, PaymentMethod.ALIPAY),
        confirmIsolatedPodPayment(db, 1, PaymentMethod.ALIPAY),
      ]);
      expect(race.filter(Boolean)).toHaveLength(1);
      expect((await pool.query("SELECT COUNT(*) n FROM pod_order_outbox"))[0]).toEqual([{ n: 2 }]);
      const sharedNonce = nonce();
      const first = await claimPodEvent(db, sharedNonce, time());
      expect(first).toBeTruthy();
      await expect(claimPodEvent(db, sharedNonce, time())).rejects.toThrow("replayed");
      const second = await claimPodEvent(db, nonce(), time());
      expect(second?.eventId).not.toBe(first?.eventId);
      expect(await claimPodEvent(db, nonce(), time())).toBeNull();
      await pool.query(
        "UPDATE pod_order_outbox SET lease_until=DATE_SUB(CURRENT_TIMESTAMP(3),INTERVAL 1 SECOND) WHERE event_id=?",
        [first!.eventId],
      );
      expect((await claimPodEvent(db, nonce(), time()))?.eventId).toBe(first!.eventId);
      const { eventId, customizationId, designRevision, selectionDigest, snapshotDigest } = first!;
      const base = {
        v: 1,
        eventId,
        customizationId,
        designRevision,
        selectionDigest,
        snapshotDigest,
      };
      const accepted = callbackSchema.parse({ ...base, status: "accepted", sequence: 1 });
      expect(await applyProductionCallback(db, nonce(), time(), accepted)).toEqual({
        duplicate: false,
      });
      expect(await applyProductionCallback(db, nonce(), time(), accepted)).toEqual({
        duplicate: true,
      });
      await expect(
        applyProductionCallback(db, nonce(), time(), {
          ...accepted,
          customizationId: "e".repeat(48),
        }),
      ).rejects.toThrow("identity mismatch");
      const rendering = callbackSchema.parse({ ...base, status: "rendering", sequence: 2 });
      expect(await applyProductionCallback(db, nonce(), time(), rendering)).toEqual({
        duplicate: false,
      });
      const ready = callbackSchema.parse({
        ...base,
        status: "outputs_reported",
        sequence: 3,
        outputs: [
          {
            fileId: "e".repeat(48),
            sha256: "f".repeat(64),
            mime: "image/png",
            bytes: 200,
            widthPx: 100,
            heightPx: 100,
            dpi: 300,
            artworkId: 1,
            templateId: 1,
            printAreaId: 1,
          },
        ],
      });
      expect(await applyProductionCallback(db, nonce(), time(), ready)).toEqual({
        duplicate: false,
      });
      expect(await applyProductionCallback(db, nonce(), time(), ready)).toEqual({
        duplicate: true,
      });
      await expect(
        applyProductionCallback(db, nonce(), time(), {
          ...ready,
          outputs: [{ ...ready.outputs![0], bytes: 201 }],
        }),
      ).rejects.toThrow("conflicting");
      await expect(
        applyProductionCallback(db, nonce(), time(), { ...rendering, sequence: 4 }),
      ).rejects.toThrow("transition");
      expect(
        (
          await pool.query(
            "SELECT production_state,sequence FROM pod_order_outbox WHERE event_id=?",
            [eventId],
          )
        )[0],
      ).toEqual([{ production_state: "outputs_reported", sequence: 3 }]);
      expect(
        (
          await pool.query("SELECT COUNT(*) n FROM pod_order_callbacks WHERE event_id=?", [eventId])
        )[0],
      ).toEqual([{ n: 3 }]);
      expect((await pool.query("SELECT status FROM orders WHERE id=1"))[0]).toEqual([
        { status: "pending_packing" },
      ]);
      expect((await pool.query("SELECT * FROM order_items ORDER BY id"))[0]).toEqual(before);
    } finally {
      await pool.end();
    }
  },
  15000,
);
