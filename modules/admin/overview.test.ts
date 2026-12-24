import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readOrderOverview } from "./overview";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "成交统计按付款时间、同一时间范围比较，排除取消订单",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.users,
        schema.orders,
        schema.orderItems,
      );
      await client.query(
        "INSERT INTO admin_readers(user_id,can_publish,can_read_overview) VALUES (42,1,1)",
      );
      await client.query("INSERT INTO users(id,name) VALUES (1,'演示用户')");
      await client.query(
        "INSERT INTO orders (id,user_id,products_count,payable_amount,status,payment_time,created_at) VALUES (1,1,2,20,'completed',current_date,current_date),(2,1,1,10,'completed',date_sub(current_date,interval 1 year),date_sub(current_date,interval 1 year)),(3,1,4,40,'canceled',current_date,current_date)",
      );
      await client.query(
        "INSERT INTO order_items(order_id,product_id,product_name,quantity,subtotal) VALUES (1,9,'商品A',2,20),(2,9,'商品A',1,10),(3,9,'商品A',4,40)",
      );
      const data = await readOrderOverview("day");
      expect(data.today).toEqual({ amount: "20.00", orders: 1, units: 2 });
      expect(data.previous).toEqual({ amount: "10.00", orders: 1, units: 1 });
      expect(data.bestSellers).toEqual([{ id: 9, name: "商品A", quantity: 2, amount: "20.00" }]);
      expect(data.salesTrend[0]).toMatchObject({
        label: "00:00",
        amount: "20.00",
        previousAmount: "10.00",
        orders: 1,
        units: 2,
      });
      const month = await readOrderOverview("month");
      expect(month.current.orders).toBe(1);
      expect(month.previous.orders).toBe(1);
      const year = await readOrderOverview("year");
      expect(year.current.units).toBe(2);
      expect(year.previous.units).toBe(1);
    } finally {
      await client.end();
    }
  },
);
