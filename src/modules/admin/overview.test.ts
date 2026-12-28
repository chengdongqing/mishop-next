import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readCatalog } from "./catalog";
import { readOrderOverview, readOverview, readUserOverview, readOrderQueue } from "./overview";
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
        schema.orders,
        schema.orderItems,
        schema.layoutBrickTabItems,
        schema.layoutBrickTabs,
        schema.layoutBricks,
      );
      await client.query(
        "INSERT INTO admin_readers(user_id,can_read_overview,can_read_catalog) VALUES (42,1,1)",
      );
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
      for (const [filter, id] of [
        ["missing", 1],
        ["out-of-stock", 2],
        ["available", 3],
        ["unpublished", 4],
      ] as const) {
        const result = await readCatalog(1, false, "/admin/products", { filter });
        expect(result.total).toBe(1);
        expect(result.items.map((row) => row.id)).toEqual([id]);
      }
      expect(report.categories).toEqual([{ id: 1, name: "测试分类", total: 4, published: 3 }]);
    } finally {
      await client.end();
    }
  },
);

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "用户统计仅授权客户读取、排除退款和取消以及无账号订单，金额和件数排行彼此独立",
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
        "INSERT INTO admin_readers(user_id,can_read_overview,can_read_customers) VALUES (42,1,1)",
      );
      await client.query(
        "INSERT INTO users(id,name,enabled,created_at) VALUES (1,'A',1,now()),(2,'B',1,now()),(3,'C',0,now())",
      );
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time) VALUES (1,1,2,200,'completed',now()),(2,2,10,100,'completed',now()),(3,1,99,999,'refunded',now()),(4,2,99,999,'canceled',now()),(5,99,99,999,'completed',now()),(6,2,1,10,'pending_payment',null)",
      );
      const data = await readUserOverview();
      expect(data).toMatchObject({
        registered: 3,
        newToday: 3,
        newMonth: 3,
        buyers: 2,
        amount: "300.00",
        orders: 2,
        units: 12,
      });
      expect(data.amountRank.map((row) => row.id)).toEqual([1, 2]);
      expect(data.quantityRank.map((row) => row.id)).toEqual([2, 1]);
      expect(await readOrderQueue()).toContainEqual({ status: "pending_payment", count: 1 });
      await client.query(
        "UPDATE users SET created_at='2024-02-29 12:00:00',gender='female' WHERE id=1",
      );
      await client.query(
        "UPDATE orders SET payment_time='2024-02-29 23:59:59',created_at='2024-02-29 23:59:59' WHERE id=1",
      );
      await client.query(
        "UPDATE orders SET payment_time='2024-03-01 00:00:00',created_at='2024-03-01 00:00:00' WHERE id=2",
      );
      const day = await readOrderOverview("day", false, "2024-02-29");
      expect(day.current).toEqual({ amount: "200.00", orders: 1, units: 2 });
      expect(day.status).toEqual([]);
      expect(day.salesTrend).toHaveLength(24);
      expect(day.periodStatuses).toContainEqual({ status: "completed", count: 1 });
      const range = await readOrderOverview("range", false, "2024-02-29", "2024-03-01");
      expect(range.current.amount).toBe("300.00");
      expect(range.salesTrend.map((row) => row.amount)).toEqual(["200.00", "100.00"]);
      const customers = await readUserOverview("month", "2024-02-01");
      expect(customers).toMatchObject({ registered: 3, newUsers: 1, buyers: 1, amount: "200.00" });
      expect(customers.genders).toEqual([{ gender: "female", count: 1 }]);
      await client.query("UPDATE admin_readers SET can_read_customers=0 WHERE user_id=42");
      await expect(readUserOverview()).rejects.toThrow();
    } finally {
      await client.end();
    }
  },
);
