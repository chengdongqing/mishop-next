import { expect, it } from "vite-plus/test";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import {
  freezeEffectPreview,
  linkOrderEffectPreviews,
  readEffectPreview,
  effectPreviewUrls,
} from "./effect-preview-repository";
import { cleanupEffectPreviews } from "./effect-preview-cleanup";
import { normalizeEffectPreview } from "./effect-preview-image";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import type { RowDataPacket } from "mysql2/promise";
it.skipIf(process.env.MISHOP_EFFECT_FIXTURE !== "1")(
  "real isolated WebP freeze/cart/order exact ownership, legacy isolation, rollback, cleanup",
  async () => {
    if (
      !process.env.DATABASE_URL ||
      process.env.DATABASE_URL !== process.env.EMPTY_EFFECT_FIXTURE_URL ||
      !new URL(process.env.DATABASE_URL).pathname.endsWith("/mishop_effect_fixture") ||
      new URL(process.env.DATABASE_URL).hostname !== "127.0.0.1"
    )
      throw Error("Refusing nonisolated database");
    const db = getDatabase(),
      pool = db.$client;
    const revision = "a".repeat(64),
      lineKey = "b".repeat(64),
      cust = JSON.stringify({
        designRevision: revision,
        production: { kind: "mishop.native-checkout" },
      }),
      scope = { userId: 1, productId: 2, skuId: 3, lineKey, revision };
    const image = await normalizeEffectPreview(
      await sharp({ create: { width: 100, height: 80, channels: 3, background: "#ff4400" } })
        .png()
        .toBuffer(),
    );
    const other = await normalizeEffectPreview(
      await sharp({ create: { width: 100, height: 80, channels: 3, background: "#0044ff" } })
        .png()
        .toBuffer(),
    );
    const line = {
      id: 4,
      lineKey,
      customization: { production: { kind: "mishop.native-checkout" } },
    };
    try {
      await pool.query(
        "CREATE TABLE cart_items(id BIGINT UNSIGNED PRIMARY KEY,user_id INT,product_id INT,sku_id INT,line_key CHAR(64),customization JSON,checked TINYINT, UNIQUE(user_id,sku_id,line_key))",
      );
      await pool.query("CREATE TABLE orders(id BIGINT UNSIGNED PRIMARY KEY,user_id INT)");
      await pool.query(
        "CREATE TABLE order_items(id BIGINT UNSIGNED PRIMARY KEY,order_id BIGINT UNSIGNED,product_id INT,sku_id INT,line_key CHAR(64),customization JSON)",
      );
      await pool.query(
        "CREATE TABLE admin_readers(user_id INT PRIMARY KEY,can_read_orders TINYINT,can_fulfill_orders TINYINT)",
      );
      for (const statement of readFileSync(
        "migrations/043-customization-effect-previews.sql",
        "utf8",
      )
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean))
        await pool.query(statement);
      await pool.execute("INSERT INTO admin_readers VALUES(9,1,1),(8,1,0)");
      await pool.execute("INSERT INTO orders VALUES(5,1),(6,1),(7,2)");
      await pool.execute(
        "INSERT INTO order_items VALUES(40,5,2,3,?,?),(60,6,2,3,?,?),(70,7,2,3,?,?)",
        [lineKey, cust, lineKey, cust, lineKey, cust],
      );
      // old matching order 5 must NEVER appear retroactively.
      expect(await readEffectPreview("orders", 1, 40)).toBeNull();
      await expect(
        db.transaction(async (tx) => {
          await freezeEffectPreview(tx, scope, image);
          throw Error("rollback");
        }),
      ).rejects.toThrow("rollback");
      const [pre] = await pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) n FROM customization_effect_previews",
      );
      expect(Number(pre[0].n)).toBe(0);
      await db.transaction(async (tx) => {
        await freezeEffectPreview(tx, scope, image);
        await tx.execute(sql`INSERT INTO cart_items VALUES(4,1,2,3,${lineKey},${cust},1)`);
      });
      await db.transaction((tx) => freezeEffectPreview(tx, scope, other));
      expect(await readEffectPreview("cart", 1, 4)).toEqual(image.bytes);
      expect(await readEffectPreview("cart", 2, 4)).toBeNull();
      expect((await effectPreviewUrls("cart", 1, [line])).get(4)).toBe(
        "/api/customization/effect-previews/cart/4",
      );
      expect((await effectPreviewUrls("cart", 2, [line])).size).toBe(0);
      expect(await readEffectPreview("orders", 1, 40)).toBeNull();
      await db.transaction((tx) => linkOrderEffectPreviews(tx, 1, 6));
      await pool.execute("DELETE FROM cart_items WHERE id=4");
      expect(await readEffectPreview("cart", 1, 4)).toBeNull();
      expect(await readEffectPreview("orders", 1, 60)).toEqual(image.bytes);
      expect(await readEffectPreview("orders", 2, 60)).toBeNull();
      expect(await readEffectPreview("orders", 1, 40)).toBeNull();
      expect(await readEffectPreview("admin", 9, 60, 6)).toEqual(image.bytes);
      expect(await readEffectPreview("admin", 9, 60, 5)).toBeNull();
      expect(await readEffectPreview("admin", 8, 60, 6)).toBeNull();
      expect((await effectPreviewUrls("admin", 9, [{ ...line, id: 60 }], 6)).get(60)).toBe(
        "/api/admin/orders/6/effect-preview/60",
      );
      expect((await effectPreviewUrls("orders", 1, [{ ...line, id: 40 }])).size).toBe(0);
      await db.transaction((tx) =>
        freezeEffectPreview(tx, { ...scope, lineKey: "c".repeat(64) }, other),
      );
      await pool.execute(
        "UPDATE customization_effect_previews SET created_at=UTC_TIMESTAMP()-INTERVAL 2 DAY",
      );
      await cleanupEffectPreviews();
      const [after] = await pool.query<RowDataPacket[]>(
        "SELECT COUNT(*) n FROM customization_effect_previews",
      );
      expect(Number(after[0].n)).toBe(1);
      expect(await readEffectPreview("orders", 1, 60)).toEqual(image.bytes);
    } finally {
      await closeDatabase();
    }
  },
);
