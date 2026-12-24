import { confirmPayment } from "./confirm-payment";
import { cancelOrderTransaction } from "./cancel";
import { PaymentMethod, OrderStatus } from "@/enums/order";
import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import { placeOrder } from "./create";
import { writeCart } from "../cart/write";

// 多连接竞争需要共享表，仅在 CI 专用的空库中创建，随 MySQL 服务销毁。
it.skipIf(!process.env.EMPTY_CHECKOUT_DATABASE_URL)(
  "并发加购、重复下单和最后一件库存竞争",
  async () => {
    const url = new URL(process.env.EMPTY_CHECKOUT_DATABASE_URL!);
    if (url.pathname !== "/mishop_test") throw new Error("需要空的 mishop_test 测试库");
    const pool = mysql.createPool(url.href);
    try {
      const db = drizzle({ client: pool, schema, mode: "default" });
      for (const table of [
        schema.users,
        schema.shippingAddresses,
        schema.cartItems,
        schema.products,
        schema.productSkus,
        schema.orders,
        schema.orderItems,
        schema.orderEvents,
      ]) {
        const { name, columns } = getTableConfig(table);
        const definitions = columns.map((c) =>
          c.name === "id"
            ? "id INT PRIMARY KEY AUTO_INCREMENT"
            : `\`${c.name}\` ${c.getSQLType()} NULL`,
        );
        if (name === "cart_items") definitions.push("UNIQUE(user_id,sku_id)");
        await pool.query(`CREATE TABLE ${name} (${definitions.join(",")}) ENGINE=InnoDB`);
      }
      await pool.query("INSERT INTO users(id) VALUES (1),(2)");
      await pool.query(
        "INSERT INTO shipping_addresses(id,user_id,recipient_name,recipient_phone,city,address) VALUES (1,1,'A','1','[]','a'),(2,2,'B','2','[]','b')",
      );
      await pool.query("INSERT INTO products(id,name,enabled) VALUES (1,'phone',0)");
      await pool.query(
        "INSERT INTO product_skus(id,product_id,name,price,picture_url,stocks) VALUES (1,1,'red',10,'a',3),(2,1,'blue',10,'b',1)",
      );
      const add = () => writeCart(db, 1, [{ skuId: 1, quantity: 1 }], "add");
      await Promise.all([add(), add()]);
      const [cart] = await db.select().from(schema.cartItems);
      expect(cart.quantity).toBe(2);
      await pool.query("UPDATE cart_items SET checked=1");
      await pool.query(
        "INSERT INTO cart_items(id,user_id,product_id,sku_id,quantity,checked) VALUES (10,1,1,2,1,0),(11,2,1,1,1,1)",
      );
      const line = { id: cart.id, skuId: 1, quantity: 2, price: "10.00" };
      await expect(placeOrder(db, 1, 2, [line])).rejects.toThrow("收货地址");
      await expect(placeOrder(db, 1, 1, [{ ...line, price: "1.00" }])).rejects.toThrow("价格");
      await expect(placeOrder(db, 1, 1, [line])).rejects.toThrow("已下架");
      expect(await db.select().from(schema.orders)).toHaveLength(0);
      await pool.query("UPDATE products SET enabled=1 WHERE id=1");
      const submit = () => placeOrder(db, 1, 1, [line]);
      const repeated = await Promise.allSettled([submit(), submit()]);
      expect(repeated.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(
        (await db.select().from(schema.cartItems)).map((c) => c.id).sort((a, b) => a - b),
      ).toEqual([10, 11]);
      await pool.query(
        "INSERT INTO cart_items(id,user_id,product_id,sku_id,quantity,checked) VALUES (12,1,1,1,1,1)",
      );
      const race = await Promise.allSettled([
        placeOrder(db, 1, 1, [{ ...line, id: 12, quantity: 1 }]),
        placeOrder(db, 2, 2, [{ ...line, id: 11, quantity: 1 }]),
      ]);
      expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
        { stocks: 0 },
      ]);
      expect(await db.select().from(schema.orders)).toHaveLength(2);
      expect(await db.select().from(schema.orderEvents)).toHaveLength(2);
      expect(await db.select().from(schema.cartItems)).toHaveLength(2);

      const [order] = await db.select().from(schema.orders).orderBy(schema.orders.id);
      // 测试表只保留列类型，显式设置生产表的默认状态。
      await pool.query("UPDATE orders SET status='pending_payment' WHERE id=?", [order.id]);
      const [paid, canceled] = await Promise.all([
        confirmPayment(db, order.id, PaymentMethod.ALIPAY),
        cancelOrderTransaction(db, order.id, { timeout: true }),
      ]);
      expect(Number(paid) + Number(canceled)).toBe(1);
      expect(await confirmPayment(db, order.id, PaymentMethod.ALIPAY)).toBe(false);
      const [final] = await db.select().from(schema.orders).orderBy(schema.orders.id);
      expect(final.status).toBe(paid ? OrderStatus.PENDING_PACKING : OrderStatus.CANCELED);
      expect((await pool.query("SELECT stocks FROM product_skus WHERE id=1"))[0]).toEqual([
        { stocks: canceled ? 2 : 0 },
      ]);
    } finally {
      await pool.end();
    }
  },
  15000,
);
