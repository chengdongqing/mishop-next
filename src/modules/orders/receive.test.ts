import { expect, it } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { confirmReceipt } from "./receive";
import { finalizeOrderCancellation } from "@/modules/payments/repository";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "客户确认收货校验归属、支付与出库，后台关闭未付订单审计及归还库存",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      await temporaryTables(
        client,
        schema.orders,
        schema.orderEvents,
        schema.orderItems,
        schema.productSkus,
        schema.adminReaders,
        schema.orderFulfillmentEvents,
      );
      await client.query(
        "INSERT INTO orders(id,user_id,status,payment_time) VALUES(1,6,'pending_delivery',NOW()),(2,6,'pending_delivery',NOW()),(3,6,'pending_payment',NULL),(4,6,'pending_packing',NOW())",
      );
      await client.query(
        "INSERT INTO order_events(order_id,user_id,shipped_at) VALUES(1,6,NOW()),(2,6,NULL),(3,6,NULL),(4,6,NULL)",
      );
      await client.query("INSERT INTO product_skus(id,stocks) VALUES(9,4)");
      await client.query("INSERT INTO order_items(order_id,sku_id,quantity) VALUES(3,9,2)");
      await client.query("INSERT INTO admin_readers(user_id,can_close_orders) VALUES(42,0)");
      expect(await confirmReceipt(db, 7, 1)).toBe(false);
      await expect(confirmReceipt(db, 6, 2)).rejects.toThrow("订单出库记录不一致");
      expect(await confirmReceipt(db, 6, 1)).toBe(true);
      expect(await confirmReceipt(db, 6, 1)).toBe(false);
      expect(await finalizeOrderCancellation(db, 3, { adminId: 42 })).toBe(false);
      await client.query("UPDATE admin_readers SET can_close_orders=1");
      expect(await finalizeOrderCancellation(db, 4, { adminId: 42 })).toBe(false);
      expect(await finalizeOrderCancellation(db, 4, { userId: 6 })).toBe(false);
      expect(await finalizeOrderCancellation(db, 3, { adminId: 42 })).toBe(true);
      expect(await finalizeOrderCancellation(db, 3, { adminId: 42 })).toBe(false);
      const rows = await db.select().from(schema.orders).orderBy(schema.orders.id);
      expect(rows.map((row) => row.status)).toEqual([
        "completed",
        "pending_delivery",
        "canceled",
        "pending_packing",
      ]);
      expect((await db.select().from(schema.productSkus))[0].stocks).toBe(6);
      expect((await db.select().from(schema.orderFulfillmentEvents))[0]).toMatchObject({
        actorId: 42,
        nextStatus: "canceled",
        previousStatus: "pending_payment",
      });
    } finally {
      await client.end();
    }
  },
);
