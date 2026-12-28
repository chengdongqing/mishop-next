import { temporaryTables } from "@/tests/temporary-tables";
import { expect, it } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { readAccountSummary } from "./summary";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "counts visible buyer work in three statements, independently of active claims",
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
      await temporaryTables(
        client,
        schema.orders,
        schema.favoriteProducts,
        schema.afterSaleRequests,
      );
      await client.query(`INSERT INTO orders(user_id,status,is_reviewed,buyer_hidden_at) VALUES
 (7,'pending_payment',0,null),(7,'pending_packing',0,null),(7,'pending_shipping',0,null),
 (7,'pending_delivery',0,null),(7,'completed',0,null),(7,'completed',1,null),
 (7,'canceled',0,null),(7,'refunded',0,null),(7,'pending_payment',0,now()),(8,'pending_delivery',0,null)`);
      await client.query("INSERT INTO favorite_products(user_id) VALUES (7),(8)");
      await client.query(
        "INSERT INTO after_sale_requests(user_id,state) VALUES (7,'requested'),(7,'return_required'),(7,'return_sent'),(7,'refund_pending'),(7,'rejected'),(7,'withdrawn'),(7,'refunded'),(8,'requested')",
      );
      expect(await readAccountSummary(db, 7)).toEqual({
        pendingPaymentCount: 1,
        pendingShipmentCount: 2,
        pendingDeliveryCount: 1,
        pendingReviewCount: 1,
        favoriteCount: 1,
        afterSaleCount: 4,
      });
      expect(queries).toBe(3);
      expect(Object.values(await readAccountSummary(db, 9))).toEqual([0, 0, 0, 0, 0, 0]);
    } finally {
      await client.end();
    }
  },
);
