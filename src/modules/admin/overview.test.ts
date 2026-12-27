import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readOrderOverview, readOverview } from "./overview";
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
        "INSERT INTO orders (id,user_id,products_count,payable_amount,status,payment_time,created_at) VALUES (1,1,2,20,'completed',current_date,current_date),(2,1,1,10,'completed',date_sub(current_date,interval 1 year),date_sub(current_date,interval 1 year)),(3,1,4,40,'canceled',current_date,current_date),(4,1,1,19,'refunded',current_date,current_date),(5,1,1,30,'pending_packing',null,date_sub(current_date,interval 6 day))",
      );
      await client.query(
        "INSERT INTO order_items(order_id,product_id,product_name,quantity,subtotal) VALUES (1,9,'商品A',2,20),(2,9,'商品A',1,10),(3,9,'商品A',4,40),(4,9,'商品A',1,19)",
      );
      const data = await readOrderOverview("day");
      expect(data.current).toEqual({ amount: "20.00", orders: 1, units: 2 });
      expect(data.status).toContainEqual({ status: "pending_packing", count: 1 });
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

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "商品风险与可售状态互斥，待处理清单只包含已上架问题商品",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.productCategories,
        schema.products,
        schema.productSkus,
      );
      await client.query("INSERT INTO admin_readers(user_id,can_read_overview) VALUES (42,1)");
      await client.query("INSERT INTO product_categories(id,name) VALUES (1,'测试分类')");
      await client.query(
        "INSERT INTO products(id,name,category_id,enabled) VALUES (1,'无规格',1,1),(2,'无库存',1,1),(3,'可售',1,1),(4,'未上架',1,0)",
      );
      await client.query(
        "INSERT INTO product_skus(product_id,stocks,price) VALUES (2,0,10),(3,2,10)",
      );
      const report = await readOverview();
      expect(report).toMatchObject({ total: 4, published: 3, missing: 1, outOfStock: 1 });
      expect(report.issues).toEqual([
        { id: 1, name: "无规格", missing: true },
        { id: 2, name: "无库存", missing: false },
      ]);
      expect(report.categories).toEqual([{ id: 1, name: "测试分类", total: 4, published: 3 }]);
    } finally {
      await client.end();
    }
  },
);
