import { expect, it, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
import sharp from "sharp";
import { createHash } from "node:crypto";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { readCheckout } from "@/modules/cart/read";
import { approveCartCustomization } from "@/modules/cart/checkout-policy";
import { placeOrder } from "@/modules/orders/create";
import { runNativePrintJob } from "./native-print-jobs";
import { nativeCheckoutTestConfig } from "./checkout-readiness";
import type { RowDataPacket } from "mysql2/promise";

it.skipIf(process.env.MISHOP_NATIVE_CHECKOUT_TEST !== "1")(
  "real isolated checkout from native buyer cart and immutable 300DPI print proof",
  async () => {
    if (
      !nativeCheckoutTestConfig() ||
      process.env.DATABASE_URL !== process.env.EMPTY_CHECKOUT_DATABASE_URL
    )
      throw Error("Refusing non-isolated checkout");
    const db = getDatabase(),
      pool = db.$client;
    try {
      const [fixture] = await pool.query<RowDataPacket[]>(
        "SELECT slug,enabled FROM products WHERE id=100",
      );
      expect(fixture[0].slug).toBe("native-fixture");
      const [existing] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM orders");
      const advanced = process.env.MISHOP_NATIVE_ADVANCED_CHECKOUT_TEST === "1";
      expect(Number(existing[0].n)).toBe(advanced ? 1 : 0);
      await pool.execute("UPDATE cart_items SET checked=1 WHERE user_id=1 AND sku_id=1000");
      const checkout = await readCheckout(db, 1);
      expect(checkout?.products).toHaveLength(1);
      const products = checkout!.products;
      expect(products[0].lineKey).toMatch(/^[a-f0-9]{64}$/);
      expect(products[0].price).toBe("9.90");
      const approved = await approveCartCustomization(products);
      expect(approved.size).toBe(1);
      const orderId = await placeOrder(
        db,
        1,
        1,
        products.map((p) => ({
          id: p.id!,
          skuId: p.skuId,
          quantity: p.quantity,
          price: p.price,
          lineKey: p.lineKey,
        })),
        approved,
      );
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT id,line_key,customization FROM order_items WHERE order_id=?",
        [orderId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].line_key).toBe(products[0].lineKey);
      const snapshot =
        typeof rows[0].customization === "string"
          ? JSON.parse(rows[0].customization)
          : rows[0].customization;
      expect(snapshot.production.kind).toBe("mishop.native-checkout");
      expect(snapshot.production.publication).toMatchObject({
        revision: expect.any(Number),
        sourceArtifactDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
        presentationDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
      });
      if (advanced)
        expect(snapshot.production.artifact.designs[0].document.templates).toHaveLength(1);
      await expect(runNativePrintJob(orderId, rows[0].id)).rejects.toThrow("simulated paid");
      // Synthetic transition only: no provider, payment method, shipment or real account.
      await pool.execute(
        "UPDATE orders SET status='pending_packing',payment_time=NOW(),payment_order_number=? WHERE id=?",
        ["native-fixture-" + orderId, orderId],
      );
      const proof = await runNativePrintJob(orderId, rows[0].id);
      expect(proof).toMatchObject({
        status: "outputs_reported",
        mockFulfillment: true,
        outputs: [{ widthPx: 400, heightPx: 300, dpi: 300 }],
      });
      expect(await runNativePrintJob(orderId, rows[0].id)).toEqual(proof);
      const [images] = await pool.query<RowDataPacket[]>(
        "SELECT p.sha256,p.bytes,p.width_px,p.height_px,p.dpi FROM native_print_outputs p INNER JOIN native_print_jobs j ON j.event_id=p.event_id WHERE j.order_id=?",
        [orderId],
      );
      expect(images).toHaveLength(1);
      expect(createHash("sha256").update(images[0].bytes).digest("hex")).toBe(images[0].sha256);
      const metadata = await sharp(images[0].bytes).metadata();
      expect(metadata).toMatchObject({ format: "png", width: 400, height: 300, density: 300 });
      const stats = await sharp(images[0].bytes).stats();
      expect(stats.channels.some((c) => c.max - c.min > 20)).toBe(true);
      const [order] = await pool.query<RowDataPacket[]>(
        "SELECT status,payment_order_number FROM orders WHERE id=?",
        [orderId],
      );
      expect(order[0]).toMatchObject({
        status: "pending_packing",
        payment_order_number: "native-fixture-" + orderId,
      });
      console.log(
        "Isolated native checkout and PNG proof: 400×300 @300 DPI; immutable output and idempotent replay verified.",
      );
    } finally {
      await closeDatabase();
    }
  },
  120000,
);
