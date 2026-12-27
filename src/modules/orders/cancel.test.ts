import { expect, it } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { finalizeOrderCancellation } from "@/modules/payments/repository";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "取消订单校验归属、超时状态、回滚和重复执行",
  async () => {
    const connection = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client: connection, schema, mode: "default" });
      // 同一连接上的临时表会在断开连接后自动释放。
      for (const table of [
        "orders (id int primary key,user_id int,status varchar(32),payment_time timestamp null,created_at timestamp null)",
        "order_events (order_id int primary key,canceled_at timestamp null)",
        "order_items (order_id int,sku_id int,quantity int)",
        "product_skus (id int primary key,stocks int)",
      ])
        await connection.query("CREATE TEMPORARY TABLE " + table + " ENGINE=InnoDB");
      await connection.query(
        "INSERT INTO orders VALUES (1,7,'pending_payment',NULL,NOW()),(2,7,'pending_packing',NOW(),NOW())",
      );
      await connection.query("INSERT INTO order_events VALUES (1,NULL),(2,NULL)");
      await connection.query("INSERT INTO order_items VALUES (1,1,2),(1,2,1)");
      await connection.query("INSERT INTO product_skus VALUES (1,4)");
      expect(await finalizeOrderCancellation(db, 1, { userId: 8 })).toBe(false);
      expect(await finalizeOrderCancellation(db, 1, { timeout: true })).toBe(false);
      expect(await finalizeOrderCancellation(db, 2, { timeout: true })).toBe(false);
      await expect(finalizeOrderCancellation(db, 1, { userId: 7 })).rejects.toThrow("库存归还失败");
      expect(
        (await connection.query("SELECT canceled_at FROM order_events WHERE order_id=1"))[0],
      ).toEqual([{ canceled_at: null }]);
      await connection.query("INSERT INTO product_skus VALUES (2,0)");
      await connection.query("UPDATE orders SET created_at='2000-01-01 00:00:00' WHERE id=1");
      expect(await finalizeOrderCancellation(db, 1, { timeout: true })).toBe(true);
      expect(await finalizeOrderCancellation(db, 1, { userId: 7 })).toBe(false);
      expect((await connection.query("SELECT stocks FROM product_skus ORDER BY id"))[0]).toEqual([
        { stocks: 6 },
        { stocks: 1 },
      ]);
    } finally {
      await connection.end();
    }
  },
);
