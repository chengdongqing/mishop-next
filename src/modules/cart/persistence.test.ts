import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { readCart, readCheckout } from "./read";
import { writeCart, patchCart, checkCart, deleteCartItems, acceptCartReprice } from "./write";
import { cartSummary } from "./state";

it.skipIf(!process.env.TEST_DATABASE_URL)("购物车读写隔离、访客同步事务与结算快照", async () => {
  const pool = mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 1 });
  try {
    const db = drizzle({ client: pool, schema, mode: "default" });
    await pool.query("CREATE TEMPORARY TABLE users(id INT PRIMARY KEY)");
    await pool.query(
      "CREATE TEMPORARY TABLE products(id INT PRIMARY KEY, name VARCHAR(50), slug VARCHAR(50), enabled BOOLEAN, launch_status VARCHAR(20) NULL, launch_starts_at DATETIME(3) NULL,picture_url VARCHAR(200) DEFAULT '/product.png',variant_media JSON NULL)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE product_skus(id INT PRIMARY KEY, product_id INT, name VARCHAR(50), picture_url VARCHAR(50), price DECIMAL(10,2), stocks INT, limits INT, attribute_revision INT NOT NULL DEFAULT 1,deleted_at DATETIME(3) NULL,gallery JSON NULL,attributes JSON NULL,media_override BOOLEAN DEFAULT FALSE)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE cart_items(id INT AUTO_INCREMENT PRIMARY KEY, user_id INT, product_id INT, sku_id INT, " +
        "line_key VARCHAR(64) NOT NULL DEFAULT '', customization JSON NULL, flash_item_id BIGINT UNSIGNED NULL, flash_unit_price DECIMAL(10,2) NULL, " +
        "attribute_revision INT NOT NULL DEFAULT 1, quantity INT, checked BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,sku_id" +
        ",line_key" +
        ")) ENGINE=InnoDB",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE product_customization_configs(product_id INT PRIMARY KEY,published_revision VARCHAR(64) NULL)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE flash_sale_sessions(id BIGINT PRIMARY KEY,enabled BOOLEAN,starts_at DATETIME(3),ends_at DATETIME(3))",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE flash_sale_items(id BIGINT PRIMARY KEY,session_id BIGINT,sku_id BIGINT,price DECIMAL(10,2),capacity INT,reserved INT,per_user_limit INT)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE flash_sale_allocations(item_id BIGINT,user_id INT,quantity INT,released_at DATETIME(3) NULL)",
    );
    await pool.query("INSERT INTO users VALUES (1),(2),(3)");
    await pool.query(
      "INSERT INTO products(id,name,slug,enabled) VALUES (1,'手机','phone',1),(2,'耳机',NULL,1)",
    );
    await pool.query(
      "INSERT INTO product_skus(id,product_id,name,picture_url,price,stocks,limits) VALUES (3,1,'黑','/a.png',10.10,5,3),(4,2,'白','/b.png',0.20,2,NULL)",
    );
    await writeCart(
      db,
      1,
      [
        { skuId: 3, quantity: 1 },
        { skuId: 4, quantity: 1 },
      ],
      "add",
    );
    await writeCart(db, 2, [{ skuId: 3, quantity: 1 }], "add");
    const [second, first] = await readCart(db, 1);
    expect([second.skuId, first.skuId]).toEqual([4, 3]);
    await writeCart(
      db,
      3,
      [
        { skuId: 4, quantity: 1 },
        { skuId: 3, quantity: 1 },
      ],
      "sync",
    );
    const initialMerged = await readCart(db, 3);
    expect(initialMerged.map((p) => p.skuId)).toEqual([3, 4]);
    await writeCart(db, 3, [{ skuId: 4, quantity: 1 }], "add");
    await patchCart(db, 3, { id: initialMerged[1].id!, quantity: 1 });
    expect((await readCart(db, 3)).map((p) => p.id)).toEqual(initialMerged.map((p) => p.id));
    // Creation time wins, with ID as an unambiguous same-second tie-breaker.
    await pool.query(
      "UPDATE cart_items SET created_at='2020-01-01 00:00:00' WHERE user_id=3 AND sku_id=3",
    );
    expect((await readCart(db, 3)).map((p) => p.skuId)).toEqual([4, 3]);
    expect(first).toMatchObject({
      productName: "手机",
      skuName: "黑",
      fullName: "手机 黑",
      price: "10.10",
      checked: true,
      limits: 3,
    });
    expect((await patchCart(db, 2, { id: first.id!, quantity: 2 })).ok).toBe(false);
    await deleteCartItems(db, 2, first.id!);
    await expect(
      writeCart(
        db,
        1,
        [
          { skuId: 3, quantity: 2 },
          { skuId: 4, quantity: 3 },
        ],
        "sync",
      ),
    ).rejects.toThrow("库存不足");
    expect((await readCart(db, 1))[0].quantity).toBe(1);
    await writeCart(
      db,
      1,
      [
        { skuId: 3, quantity: 3, checked: true },
        { skuId: 4, quantity: 1, checked: false },
      ],
      "sync",
    );
    expect((await patchCart(db, 1, { id: first.id!, quantity: 4 })).ok).toBe(false);
    expect((await readCheckout(db, 1))?.summary.payableAmount).toBe("30.3");
    expect((await patchCart(db, 1, { id: second.id!, checked: true, quantity: 2 })).ok).toBe(true);
    const checkout = await readCheckout(db, 1);
    expect(checkout?.summary.payableAmount).toBe("30.7");
    expect(checkout?.products.map((p) => p.subtotal)).toEqual(["30.3", "0.4"]);
    expect(cartSummary(await readCart(db, 1)).selectedAmount).toBe(checkout?.summary.payableAmount);
    await pool.query("UPDATE products SET enabled=0 WHERE id=2");
    expect(await readCheckout(db, 1)).toBeNull();
    await pool.query("UPDATE products SET enabled=1 WHERE id=2");
    await pool.query("UPDATE product_skus SET stocks=1 WHERE id=4");
    expect(await readCheckout(db, 1)).toBeNull();
    await pool.query("UPDATE product_skus SET stocks=2,product_id=1 WHERE id=4");
    expect(await readCheckout(db, 1)).toBeNull();
    await pool.query("UPDATE product_skus SET product_id=2 WHERE id=4");
    await checkCart(db, 1, false);
    expect(await readCheckout(db, 1)).toBeNull();
    expect((await readCart(db, 2))[0].checked).toBe(true);
    await patchCart(db, 1, { id: second.id!, checked: true });
    await deleteCartItems(db, 1, "selected");
    expect((await readCart(db, 1)).map((p) => p.id)).toEqual([first.id]);
    expect(await readCart(db, 2)).toHaveLength(1);
    await pool.query(
      "INSERT INTO flash_sale_sessions VALUES (1,1,UTC_TIMESTAMP(3)-INTERVAL 1 HOUR,UTC_TIMESTAMP(3)+INTERVAL 1 HOUR)",
    );
    await pool.query("INSERT INTO flash_sale_items VALUES (9,1,3,5.00,10,0,3)");
    expect((await readCart(db, 2))[0]).toMatchObject({ price: "5.00", flashItemId: 9 });
    await writeCart(
      db,
      2,
      [{ skuId: 3, quantity: 1, flashItemId: 9, flashUnitPrice: "5.00" }],
      "add",
    );
    expect((await readCart(db, 2))[0]).toMatchObject({
      quantity: 2,
      price: "5.00",
      flashItemId: 9,
    });
    await expect(
      writeCart(db, 2, [{ skuId: 3, quantity: 1, flashItemId: 9, flashUnitPrice: "1.00" }], "add"),
    ).rejects.toThrow("闪购价格");
    await pool.query("UPDATE flash_sale_sessions SET enabled=0");
    expect((await readCart(db, 2))[0]).toMatchObject({
      price: "10.10",
      flashItemId: 9,
      flashUnitPrice: "5.00",
      flashReprice: { flashItemId: null, price: "10.10" },
      flashIssue: "闪购活动未开始或已结束",
    });
    expect(await readCheckout(db, 2)).toBeNull();
    const stale = (await readCart(db, 2))[0];
    const input = {
      id: stale.id!,
      previousItemId: 9,
      previousPrice: "5.00",
      nextItemId: null,
      nextPrice: "10.10",
    };
    await expect(acceptCartReprice(db, 1, input)).rejects.toThrow();
    await expect(acceptCartReprice(db, 2, { ...input, nextPrice: "1.00" })).rejects.toThrow("价格");
    await expect(acceptCartReprice(db, 2, { ...input, previousPrice: "1.00" })).rejects.toThrow(
      "价格",
    );
    await acceptCartReprice(db, 2, input);
    expect((await readCart(db, 2))[0]).toMatchObject({ price: "10.10", flashItemId: null });
    expect((await readCheckout(db, 2))?.summary.payableAmount).toBe("20.2");
    const line = (await readCart(db, 2))[0];
    await pool.query("UPDATE product_skus SET deleted_at=UTC_TIMESTAMP(3) WHERE id=3");
    expect((await readCart(db, 2))[0]).toMatchObject({
      id: line.id,
      skuId: 3,
      skuName: "黑",
      pictureUrl: "/a.png",
      skuDeleted: true,
      attributeIssue: "规格已失效，请移除",
      enabled: false,
    });
    expect(await readCheckout(db, 2)).toBeNull();
    expect(await patchCart(db, 2, { id: line.id!, quantity: 1 })).toMatchObject({
      ok: false,
      error: "规格已失效，请移除",
    });
    await expect(writeCart(db, 2, [{ skuId: 3, quantity: 1 }], "add")).rejects.toThrow(
      "规格已失效",
    );
    expect(await patchCart(db, 2, { id: line.id!, checked: false })).toMatchObject({ ok: true });
    expect(await patchCart(db, 2, { id: line.id!, checked: true })).toMatchObject({
      ok: false,
      error: "规格已失效，请移除",
    });
    await checkCart(db, 2, true);
    expect((await readCart(db, 2))[0].checked).toBe(false);
    await deleteCartItems(db, 2, line.id!);
    expect(await readCart(db, 2)).toHaveLength(0);
    await writeCart(
      db,
      2,
      [
        { skuId: 3, quantity: 99, checked: true },
        { skuId: 4, quantity: 1, checked: true },
      ],
      "sync",
    );
    expect(
      (await readCart(db, 2)).map((p) => ({
        skuId: p.skuId,
        checked: p.checked,
        deleted: p.skuDeleted,
      })),
    ).toEqual([
      { skuId: 4, checked: true, deleted: undefined },
      { skuId: 3, checked: false, deleted: true },
    ]);
    expect((await readCheckout(db, 2))?.products.map((p) => p.skuId)).toEqual([4]);
    expect((await pool.query("SELECT stocks FROM product_skus WHERE id=3"))[0]).toEqual([
      { stocks: 5 },
    ]);
  } finally {
    await pool.end();
  }
});
