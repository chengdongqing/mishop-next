import { temporaryTables } from "@/tests/temporary-tables";
import { expect, it } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { readOrders, readOrder } from "./read";
import { orderQuery } from "./query";
it("订单筛选忽略未知状态和非法页码", () => {
  expect(orderQuery({ status: "bad", page: "-2", q1: ["手机", "电视"] })).toEqual({
    keyword: "手机",
    status: undefined,
    size: 10,
    page: 1,
  });
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "订单按用户分页，匹配一项也返回全部明细，列表仅查三次",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      let queries = 0;
      const db = drizzle({
        client,
        schema,
        mode: "default",
        logger: {
          logQuery() {
            queries++;
          },
        },
      });
      await temporaryTables(client, schema.orders, schema.orderItems);
      await client.query(
        "INSERT INTO orders (id,user_id,order_number,recipient_phone,created_at) VALUES (1,7,'A','13900000000',now()),(2,7,'B','13900000000',now()),(3,8,'C','13900000000',now())",
      );
      await client.query(
        "INSERT INTO order_items (id,order_id,product_name) VALUES (1,1,'手机'),(2,1,'电视'),(3,2,'手机'),(4,2,'手机'),(5,3,'手机')",
      );
      const result = await readOrders(db, 7, orderQuery({ q1: "手机" }));
      expect(queries).toBe(3);
      expect(result.total).toBe(2);
      expect(result.data.map((o) => [o.id, o.items.map((i) => i.id)])).toEqual([
        [2, [3, 4]],
        [1, [1, 2]],
      ]);
      expect(result.data[0].recipientPhone).toBe("139****0000");
      expect(await readOrder(db, 7, 3)).toBeNull();
      expect((await readOrders(db, 7, { page: 2, size: 1 })).data[0].id).toBe(1);
    } finally {
      await client.end();
    }
  },
);
