import { expect, it, vi } from "vite-plus/test";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import { admitLaunch, databaseClock } from "./policy";
import { saveLaunch } from "./admin";
import { readLaunchCards, readProductLaunch } from "./read";
import { writeCart } from "@/modules/cart/write";
import { readCheckout } from "@/modules/cart/read";
import { placeOrder } from "@/modules/orders/create";
import { saveFlashSession } from "@/modules/flash-sale/admin-write";
import { finalizeOrderCancellation } from "@/modules/payments/repository";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
vi.mock("@/modules/admin/catalog", () => ({ requireCatalogReader: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: vi.fn() }));
it.skipIf(!process.env.MISHOP_LAUNCH_FIXTURE)(
  "real DB/Redis launch pre-order embargo, boundary, stock contention and restore",
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    expect(url.hostname).toBe("127.0.0.1");
    expect(url.pathname).toBe("/mishop_launch_fixture");
    expect(url.port).not.toBe("3306");
    const db = getDatabase(),
      pool = db.$client,
      redis = getRedis();
    const insert = async (q: string, p: unknown[] = []) =>
      Number((await pool.query<ResultSetHeader>(q, p))[0].insertId);
    const rows = async (q: string, p: unknown[] = []) =>
      (await pool.query<RowDataPacket[]>(q, p))[0];
    const actor = await insert(
      "INSERT INTO users(name,email) VALUES('Launch Admin','launch-admin@example.test')",
    );
    await pool.query(
      "INSERT INTO admin_readers(user_id,can_manage_launches,can_manage_flash_sales,can_edit_catalog,can_publish) VALUES(?,1,1,1,1)",
      [actor],
    );
    const product = await insert(
      "INSERT INTO products(name,picture_url,price,category_id,enabled) VALUES('LAUNCH_FIXTURE','/logo.png',100,1,1)",
    );
    const sku = await insert(
      "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks,limits) VALUES(?,'A',100,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),3,1)",
      [product],
    );
    const accounts = await Promise.all(
      Array.from({ length: 14 }, async (_, i) => {
        const user = await insert("INSERT INTO users(name,email) VALUES(?,?)", [
          "Test" + i,
          `launch-${i}@example.test`,
        ]);
        const address = await insert(
          "INSERT INTO shipping_addresses(user_id,recipient_name,recipient_phone,city,address) VALUES(?,'A','10000000000',JSON_ARRAY(),'Fixture')",
          [user],
        );
        return { user, address };
      }),
    );
    const add = (i: number, mode: "add" | "sync" = "add") =>
      writeCart(db, accounts[i].user, [{ skuId: sku, quantity: 1, attributeRevision: 1 }], mode);
    try {
      // Preexisting cart line must remain blocked after scheduling, not silently converted.
      await add(0);
      const startsAt = new Date((await databaseClock(db)) + 15000).toISOString();
      const draft = {
        productId: product,
        status: "scheduled",
        startsAt,
        expected: { status: null, startsAt: null },
      };
      expect((await saveLaunch(db, accounts[0].user, draft)).ok).toBe(false);
      const scheduled = await saveLaunch(db, actor, draft);
      expect(scheduled).toMatchObject({ ok: true });
      expect((await readLaunchCards(db)).some((r) => r.id === product)).toBe(true);
      expect((await readProductLaunch(db, product))?.status).toBe("scheduled");
      const nativeProduct = await insert(
        "INSERT INTO products(name,picture_url,price,category_id,enabled,launch_status,launch_starts_at) VALUES('POD_LAUNCH','/logo.png',100,1,1,'scheduled',UTC_TIMESTAMP(3)+INTERVAL 1 HOUR)",
      );
      const nativeSku = await insert(
        "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,'POD',100,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),2)",
        [nativeProduct],
      );
      await pool.query(
        "INSERT INTO product_customization_configs(product_id,revision,published_revision,published_digest,published_preview,updated_by) VALUES(?,1,1,REPEAT('a',64),JSON_OBJECT('digest',REPEAT('a',64)),?)",
        [nativeProduct, actor],
      );
      const trusted = {
        lineKey: "a".repeat(64),
        snapshot: {
          version: 1 as const,
          campaignId: 1,
          podProductId: 1,
          designRevision: "fixture",
          selections: { name: "A" },
          display: [{ label: "Name", value: "A" }],
          production: { kind: "mishop.native-checkout" },
        },
      };
      await expect(
        writeCart(
          db,
          accounts[0].user,
          [
            {
              skuId: nativeSku,
              quantity: 1,
              trustedProductId: nativeProduct,
              trustedCustomization: trusted,
            },
          ],
          "add",
        ),
      ).rejects.toThrow("新品尚未开售");
      const existing = (
        await rows("SELECT id FROM cart_items WHERE user_id=?", [accounts[0].user])
      )[0];
      const buy = (i: number, id: number) =>
        placeOrder(db, accounts[i].user, accounts[i].address, [
          { id, skuId: sku, quantity: 1, price: "100.00", attributeRevision: 1 },
        ]);
      expect(await readCheckout(db, accounts[0].user)).toBeNull();
      await expect(buy(0, existing.id)).rejects.toThrow("新品尚未开售");
      const forbidden = await Promise.allSettled(
        accounts.slice(1).map((_, i) => add(i + 1, i % 2 ? "add" : "sync")),
      );
      expect(
        forbidden.every(
          (r) => r.status === "rejected" && String(r.reason).includes("新品尚未开售"),
        ),
      ).toBe(true);
      const flash = {
        title: "pre-launch",
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 60000).toISOString(),
        enabled: true,
        items: [{ skuId: sku, price: "50.00", capacity: 2, perUserLimit: 1 }],
      };
      expect((await saveFlashSession(db, actor, flash)).ok).toBe(false);
      // Synthetic existing flash bypasses admin UI and still cannot order before launch.
      const session = await insert(
        "INSERT INTO flash_sale_sessions(title,starts_at,ends_at,enabled) VALUES('prelaunch',UTC_TIMESTAMP(3)-INTERVAL 1 SECOND,UTC_TIMESTAMP(3)+INTERVAL 1 MINUTE,1)",
      );
      const item = await insert(
        "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,50,2,1)",
        [session, sku],
      );
      await expect(
        placeOrder(db, accounts[0].user, accounts[0].address, [
          {
            id: existing.id,
            skuId: sku,
            quantity: 1,
            price: "50.00",
            flashItemId: item,
            attributeRevision: 1,
          },
        ]),
      ).rejects.toThrow("新品尚未开售");
      await pool.query("UPDATE flash_sale_sessions SET enabled=0 WHERE id=?", [session]);
      expect((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks).toBe(3);
      // Move the launch near the DB clock after negative coverage, wait to actual boundary.
      await pool.query(
        "UPDATE products SET launch_starts_at=UTC_TIMESTAMP(3)+INTERVAL 1 SECOND WHERE id=?",
        [product],
      );
      const before = await readProductLaunch(db, product);
      expect(before!.startsAt).toBeGreaterThan(before!.serverNow);
      await expect(add(1)).rejects.toThrow("新品尚未开售");
      while ((await databaseClock(db)) < before!.startsAt)
        await new Promise((r) => setTimeout(r, 20));
      await Promise.all(accounts.slice(1).map((_, i) => add(i + 1)));
      const cart = await rows("SELECT user_id,id FROM cart_items WHERE product_id=?", [product]);
      const requests = cart.map((r) =>
        buy(
          accounts.findIndex((a) => a.user === r.user_id),
          r.id,
        ),
      );
      const result = await Promise.allSettled([
        ...requests,
        buy(
          accounts.findIndex((a) => a.user === cart[0].user_id),
          cart[0].id,
        ),
      ]);
      const ok = result.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<number>[];
      expect(ok.length).toBe(3);
      expect((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks).toBe(0);
      expect(
        (await rows("SELECT COUNT(*) n FROM order_items WHERE product_id=?", [product]))[0].n,
      ).toBe(3);
      await pool.query("UPDATE orders SET created_at='2000-01-01 00:00:00' WHERE id=?", [
        ok[0].value,
      ]);
      const canceled = await Promise.all([
        finalizeOrderCancellation(db, ok[0].value, { timeout: true }),
        finalizeOrderCancellation(db, ok[0].value, { timeout: true }),
      ]);
      expect(canceled.filter(Boolean)).toHaveLength(1);
      expect((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks).toBe(1);
      // Redis caps accepted global and per-user events; ordinary reads never need it.
      await new Promise((r) => setTimeout(r, 1100));
      const same = await Promise.all(
        Array.from({ length: 10 }, () => admitLaunch(accounts[0].user, "cart")),
      );
      expect(same.filter(Boolean)).toHaveLength(3);
      await new Promise((r) => setTimeout(r, 1100));
      const all = await Promise.all(
        Array.from({ length: 60 }, (_, i) => admitLaunch(i + 1000, "cart")),
      );
      expect(all.filter(Boolean)).toHaveLength(30);
      const stored = (
        await rows(
          "SELECT launch_status status,DATE_FORMAT(launch_starts_at,'%Y-%m-%d %H:%i:%s.%f') starts FROM products WHERE id=?",
          [product],
        )
      )[0];
      // Use exact Drizzle values for optimistic lock.
      const current = (await db.query.products.findFirst({
        where: (p, { eq }) => eq(p.id, product),
      }))!;
      expect(
        (
          await saveLaunch(db, actor, {
            productId: product,
            status: "paused",
            startsAt: new Date(before!.startsAt).toISOString(),
            expected: { status: stored.status, startsAt: current.launchStartsAt },
          })
        ).ok,
      ).toBe(true);
      await expect(add(1)).rejects.toThrow("新品首发已暂停");
      const paused = (await db.query.products.findFirst({
        where: (p, { eq }) => eq(p.id, product),
      }))!;
      expect(
        (
          await saveLaunch(db, actor, {
            productId: product,
            status: "ordinary",
            startsAt: null,
            expected: { status: paused.launchStatus, startsAt: paused.launchStartsAt },
          })
        ).ok,
      ).toBe(true);
      expect(await readProductLaunch(db, product)).toBeNull();
      // Actual Redis connection outage: rush fails closed, ordinary goods are not throttled.
      const more = await insert(
        "INSERT INTO users(name,email) VALUES('Outage Test','outage-test@example.test')",
      );
      await pool.query(
        "UPDATE products SET launch_status='scheduled',launch_starts_at=UTC_TIMESTAMP(3) WHERE id=?",
        [product],
      );
      redis.disconnect();
      await expect(writeCart(db, more, [{ skuId: sku, quantity: 1 }], "add")).rejects.toThrow(
        "新品抢购请求较多",
      );
      await pool.query("UPDATE products SET launch_status=NULL,launch_starts_at=NULL WHERE id=?", [
        product,
      ]);
      await expect(
        writeCart(db, more, [{ skuId: sku, quantity: 1 }], "add"),
      ).resolves.toBeUndefined();

      expect((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks).toBe(1);
    } finally {
      await closeDatabase();
      redis.disconnect();
    }
  },
  45000,
);
