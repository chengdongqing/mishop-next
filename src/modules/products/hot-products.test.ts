import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { temporaryTables } from "@/tests/temporary-tables";
import * as schema from "@/lib/schema";
import { readRankedHotProductNames, findHotProductNames } from "./hot-products";
import { getDatabase } from "@/infrastructure/database";

vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "真实点击优先，已付款销量补充，去重且仅启用、有真实数据的Top10",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" }) as unknown as ReturnType<
        typeof getDatabase
      >;
      vi.mocked(getDatabase).mockReturnValue(db);
      await temporaryTables(
        client,
        schema.products,
        schema.customerBehaviorEvents,
        schema.orders,
        schema.orderItems,
      );
      const values = [
        [1, "Alpha", "alpha", 1],
        [2, "Beta", null, 1],
        [3, "Hidden", "hidden", 0],
        [4, "Stale", "stale", 1],
        [5, "Refunded", null, 1],
        [6, "alpha", "alpha2", 1],
        [7, "No signal", null, 1],
        [8, "Canceled", null, 1],
        [9, "Unpaid", null, 1],
        ...Array.from({ length: 12 }, (_, i) => [i + 10, `Product ${i}`, null, 1]),
      ];
      await client.query("INSERT INTO products(id,name,slug,enabled) VALUES ?", [values]);
      await client.query(
        "INSERT INTO customer_behavior_events(user_id,event_type,page,created_at) VALUES (1,'product_click','/products/alpha',now()),(1,'product_click','/products/1/buy',now()),(1,'product_click','/products/alpha2',now()),(1,'product_click','/products/hidden',now()),(1,'product_click','/products/stale',date_sub(now(),interval 31 day)),(1,'page_view','/products/7',now())",
      );
      await client.query(
        "INSERT INTO orders(id,payment_time,status) VALUES (1,now(),'completed'),(2,now(),'refunded'),(3,now(),'canceled'),(4,null,'pending_payment')",
      );
      await client.query("INSERT INTO order_items(order_id,product_id,quantity) VALUES ?", [
        [
          [1, 2, 100],
          [1, 3, 900],
          [2, 5, 900],
          [3, 8, 900],
          [4, 9, 900],
          ...Array.from({ length: 12 }, (_, i) => [1, i + 10, 12 - i]),
        ],
      ]);
      const top = await readRankedHotProductNames(db);
      expect(top).toEqual([
        "Alpha",
        "Beta",
        ...Array.from({ length: 8 }, (_, i) => `Product ${i}`),
      ]);
      await client.query("UPDATE products SET translations=? WHERE id=1", [
        JSON.stringify({ en: { name: "Alpha English" } }),
      ]);
      expect((await readRankedHotProductNames(db, "en"))[0]).toBe("Alpha English");
      expect(await findHotProductNames(100)).toHaveLength(10);
      expect(await findHotProductNames(1)).toEqual(["Alpha"]);
      expect(await findHotProductNames(0)).toEqual([]);
      // Despite higher ordinary clicks and paid units for other products, the
      // one actually clicked from keyword results receives the first rank.
      await client.query(
        "INSERT INTO customer_behavior_events(user_id,event_type,page,created_at) VALUES (1,'search_result_click','/products/12/buy',now()),(1,'search_result_click','/products/hidden',now()),(1,'search_result_click','/products/stale',date_sub(now(),interval 31 day))",
      );
      expect((await readRankedHotProductNames(db)).slice(0, 3)).toEqual([
        "Product 2",
        "Alpha",
        "Beta",
      ]);
      await client.query("UPDATE products SET enabled=0 WHERE id IN (1,6)");
      expect((await readRankedHotProductNames(db)).slice(0, 2)).toEqual(["Product 2", "Beta"]);
    } finally {
      await client.end();
    }
  },
);
