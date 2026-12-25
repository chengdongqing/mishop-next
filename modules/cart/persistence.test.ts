import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { readCart, readCheckout } from "./read";
import { writeCart, patchCart, checkCart, deleteCartItems } from "./write";
import { cartSummary } from "./state";

it.skipIf(!process.env.TEST_DATABASE_URL)("购物车读写隔离、访客同步事务与结算快照", async () => {
  const pool = mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 1 });
  try {
    const db = drizzle({ client: pool, schema, mode: "default" });
    await pool.query("CREATE TEMPORARY TABLE users(id INT PRIMARY KEY)");
    await pool.query(
      "CREATE TEMPORARY TABLE products(id INT PRIMARY KEY, name VARCHAR(50), slug VARCHAR(50), enabled BOOLEAN)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE product_skus(id INT PRIMARY KEY, product_id INT, name VARCHAR(50), picture_url VARCHAR(50), price DECIMAL(10,2), stocks INT, limits INT)",
    );
    await pool.query(
      "CREATE TEMPORARY TABLE cart_items(id INT AUTO_INCREMENT PRIMARY KEY, user_id INT, product_id INT, sku_id INT, " +
        "line_key VARCHAR(64) NOT NULL DEFAULT '', customization JSON NULL, " +
        "quantity INT, checked BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,sku_id" +
        ",line_key" +
        ")) ENGINE=InnoDB",
    );
    await pool.query("INSERT INTO users VALUES (1),(2)");
    await pool.query("INSERT INTO products VALUES (1,'手机','phone',1),(2,'耳机',NULL,1)");
    await pool.query(
      "INSERT INTO product_skus VALUES (3,1,'黑','/a.png',10.10,5,3),(4,2,'白','/b.png',0.20,2,NULL)",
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
    const [first, second] = await readCart(db, 1);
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
  } finally {
    await pool.end();
  }
});
