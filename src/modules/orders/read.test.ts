import { temporaryTables } from "@/tests/temporary-tables";
import { expect, it } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { readOrders, readOrder, hasOwnedOrder, readOwnedPaymentStatus } from "./read";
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
  "订单按用户分页，匹配一项也返回全部明细，列表固定四次（首次额外检查数据库字段）",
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
      await temporaryTables(client, schema.orders, schema.orderItems, schema.afterSaleRequests);
      await client.query(
        "INSERT INTO orders (id,user_id,order_number,recipient_phone,created_at) VALUES (1,7,'A','13900000000',now()),(2,7,'B','13900000000',now()),(3,8,'C','13900000000',now())",
      );
      await client.query(
        "INSERT INTO order_items (id,order_id,product_name) VALUES (1,1,'手机'),(2,1,'电视'),(3,2,'手机'),(4,2,'手机'),(5,3,'手机')",
      );
      await client.query(
        "INSERT INTO after_sale_requests (id,order_id,user_id,state) VALUES (1,2,7,'requested'),(2,1,8,'requested')",
      );
      const result = await readOrders(db, 7, orderQuery({ q1: "手机" }));
      // First read also runs the cached native order schema check.
      expect(queries).toBe(5);
      const beforeWarm = queries;
      await readOrders(db, 7, orderQuery({ q1: "手机" }));
      expect(queries - beforeWarm).toBe(4);
      expect(result.data.map((o) => [o.id, o.afterSaleActive])).toEqual([
        [2, true],
        [1, false],
      ]);
      expect(result.total).toBe(2);
      expect(result.data.map((o) => [o.id, o.items.map((i) => i.id)])).toEqual([
        [2, [4, 3]],
        [1, [2, 1]],
      ]);
      expect(result.data[0].recipientPhone).toBe("139****0000");
      expect(await readOrder(db, 7, 3)).toBeNull();
      expect(await readOrder(db, 7, 0)).toBeNull();
      expect((await readOrders(db, 7, { size: 10000 })).size).toBe(100);
      expect((await readOrders(db, 7, { size: 0, page: NaN })).page).toBe(1);
      expect((await readOrders(db, 7, { keyword: " 手机 " })).total).toBe(2);
      expect((await readOrders(db, 7, { page: 2, size: 1 })).data[0].id).toBe(1);
      await client.query("UPDATE orders SET buyer_hidden_at=NOW() WHERE id=1");
      const visible = await readOrders(db, 7, { keyword: "手机" });
      expect(visible.total).toBe(1);
      expect(visible.data.map((o) => o.id)).toEqual([2]);
      const clamped = await readOrders(db, 7, { page: 2, size: 1 });
      expect([clamped.page, clamped.pages, clamped.data[0].id]).toEqual([1, 1, 2]);
      await client.query(
        "UPDATE orders SET status='completed',payment_method='alipay', payment_time=NOW() WHERE id=1",
      );
      const beforeProjections = queries;
      expect(await hasOwnedOrder(db, 7, 1)).toBe(true);
      expect(await readOwnedPaymentStatus(db, 7, 1)).toEqual({
        status: "completed",
        paymentTime: expect.any(Date),
        paymentMethod: "alipay",
      });
      expect(queries - beforeProjections).toBe(2);
      for (const id of [3, 999]) {
        expect(await hasOwnedOrder(db, 7, id)).toBe(false);
        expect(await readOwnedPaymentStatus(db, 7, id)).toBeNull();
      }
      // Direct own detail remains accessible for receipt/after-sale rights.
      expect((await readOrder(db, 7, 1))?.items.map((item) => item.id)).toEqual([2, 1]);
      expect((await readOrder(db, 7, 2))?.afterSaleActive).toBe(true);
    } finally {
      await client.end();
    }
  },
);
