import { readOverviewClock } from "./overview-window";
import { readItemReport } from "./product-overview";
import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readCatalog } from "./catalog";
import {
  readAccountSnapshot,
  readOrderOverview,
  readOverview,
  readProductSales,
  readUserOverview,
  readOrderQueue,
} from "./overview";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "成交统计按付款时间、同一时间范围比较，排除取消订单",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      await client.query("SET time_zone='+00:00'");
      await client.query("SET timestamp=unix_timestamp('2026-12-30 02:40:00')");
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.users,
        schema.afterSaleRequests,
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
      await client.query(
        "insert into after_sale_requests(state) values ('requested'),('return_required'),('return_sent'),('refund_pending'),('refunded'),('withdrawn')",
      );
      await client.query("ALTER TABLE orders MODIFY payment_time datetime");
      expect(await readOverviewClock()).toEqual({ today: "2026-12-30", hour: 10 });
      const data = await readOrderOverview("day");
      expect(data.salesTrend).toHaveLength(11);
      expect(data.distribution[11]).toMatchObject({ orders: null, people: null });
      expect(data.distribution).toHaveLength(24);
      expect(data.distribution.at(-1)?.label).toBe("23:00");
      expect(data.distribution.filter((row) => row.orders !== null)).toHaveLength(
        data.salesTrend.length,
      );
      expect(
        data.distribution.slice(data.salesTrend.length).every((row) => row.people === null),
      ).toBe(true);
      expect(data.current).toEqual({ amount: "20.00", orders: 1, units: 2 });
      expect(data.status).toContainEqual({ status: "pending_packing", count: 1 });
      expect(data.previous).toEqual({ amount: "10.00", orders: 1, units: 1 });
      expect(data.status).toContainEqual({ status: "afterSales", count: 3 });
      expect(data.salesTrend[8]).toMatchObject({
        label: "08:00",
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
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time,created_at) VALUES (41,1,1,40,'completed','2026-12-29 16:00:00','2026-12-29 16:00:00'),(42,1,1,41,'completed','2026-12-29 15:59:59','2026-12-29 15:59:59'),(43,1,1,42,'completed','2025-12-30 02:41:00','2025-12-30 02:41:00')",
      );
      for (const zone of ["+00:00", "+08:00"]) {
        await client.query("set time_zone=?", [zone]);
        const local = await readOrderOverview("day");
        expect(local.current.amount).toBe("60.00");
        expect(local.previous.amount).toBe("10.00");
        expect(local.salesTrend[0].amount).toBe("40.00");
        expect(local.distribution[0].orders).toBe(1);
      }
      await client.query("set time_zone='+00:00'");
      await client.query("set timestamp=unix_timestamp('2026-12-30 16:01:00')");
      expect(await readOverviewClock()).toEqual({ today: "2026-12-31", hour: 0 });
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
      await client.query("SET time_zone='+00:00'");
      await client.query("SET timestamp=unix_timestamp('2026-12-30 02:40:00')");
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.customerBehaviorEvents,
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
      expect(report).toMatchObject({ available: 1, sku: 2, stock: 2, low: 1, unpublished: 1 });
      expect(report.previews.map((row) => row.issue).sort()).toEqual([
        "low",
        "missing",
        "outOfStock",
        "unpublished",
      ]);
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time) VALUES (1,1,6,99,'completed',current_date),(2,1,1,11,'refunded',current_date),(3,1,1,22,'canceled',current_date),(4,1,1,33,'pending_payment',null)",
      );
      await client.query(
        "INSERT INTO order_items(order_id,product_id,product_name,quantity,subtotal) VALUES (1,3,'A',4,12.12),(1,2,'B',2,20.23),(2,3,'A',1,11),(3,3,'A',1,22),(4,3,'A',1,33)",
      );
      const [clock] = await client.query<import("mysql2/promise").RowDataPacket[]>(
        "select date_format(current_date,'%Y-%m-%d') as today",
      );
      const date = String(clock[0].today);
      const sales = await readProductSales({ period: "day", date });
      expect(sales).toMatchObject({ units: 6, amount: "32.35", count: 2 });
      expect(sales.top.units[0].id).toBe(3);
      expect(sales.top.amount[0].id).toBe(2);
      expect(sales.trend[8]).toMatchObject({ units: 6, amount: "32.35" });
      expect(sales.categories).toEqual([{ id: 1, units: 6, amount: "32.35" }]);
      expect((await readProductSales({ period: "range", date, endDate: date })).trend).toEqual([
        { key: date, units: 6, amount: "32.35" },
      ]);
      expect(sales.comparison).toBeUndefined();
      expect(await readItemReport(3)).toBeNull();
      await client.query("UPDATE admin_readers SET can_read_orders=1 WHERE user_id=42");
      expect(await readItemReport(3)).toMatchObject({
        units: 4,
        amount: "12.12",
        orders: 1,
        buyers: null,
      });
      await client.query("UPDATE admin_readers SET can_read_customers=1 WHERE user_id=42");
      expect(await readItemReport(2)).toMatchObject({
        units: 2,
        amount: "20.23",
        orders: 1,
        buyers: 1,
      });
      expect(await readItemReport(9999)).toBeNull();
      await client.query("UPDATE product_skus SET id=41,name='Blue' WHERE product_id=3");
      await client.query(
        "INSERT INTO product_skus(id,product_id,stocks,price,name) VALUES(42,3,0,10,'Red')",
      );
      await client.query("UPDATE order_items SET sku_id=41 WHERE product_id=3");
      await client.query(
        "INSERT INTO order_items(order_id,product_id,sku_id,sku_name,quantity,subtotal) VALUES(1,3,99,'Former',2,8)",
      );
      await client.query(
        "INSERT INTO orders(id,user_id,status,payment_time) VALUES(12,1,'completed',current_date)",
      );
      await client.query(
        "INSERT INTO order_items(order_id,product_id,sku_id,quantity,subtotal) VALUES(12,3,41,1,7)",
      );
      expect((await readItemReport(3))?.behavior).toBeUndefined();
      await client.query("UPDATE admin_readers SET can_read_behavior=1 WHERE user_id=42");
      await client.query("UPDATE products SET slug='demo' WHERE id=3");
      await client.query(
        "INSERT INTO customer_behavior_events(user_id,event_type,page,created_at) VALUES(1,'page_view','/products/demo/buy',current_date),(1,'page_view','/products/3',current_date),(2,'page_view','/products/2',current_date),(2,'product_click','/products/3',current_date),(2,'page_view','/products/3/reviews',current_date)",
      );
      const single = await readItemReport(3);
      expect(single).toMatchObject({
        buyers: 1,
        orders: 2,
        amount: "27.12",
        behavior: { views: 2 },
      });

      expect(single?.skus).toMatchObject([
        { id: 41, stock: 2, units: 5, buyers: 1, amount: "19.12" },
        { id: 42, stock: 0, units: 0, buyers: 0 },
        { id: 99, stock: null, units: 2, buyers: 1 },
      ]);
      const prior = await readItemReport(3, { period: "day", date: "2020-01-01" });
      expect(prior?.behavior).toBeNull();
      expect(prior?.stock).toEqual(single?.stock);
      expect(prior?.skus).toMatchObject([
        { id: 41, units: 0 },
        { id: 42, units: 0 },
      ]);
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time) VALUES (11,1,7,80,'completed','2023-02-28 01:15:00')",
      );
      await client.query(
        "INSERT INTO order_items(order_id,product_id,product_name,quantity,subtotal) VALUES (11,3,'A',7,67.89)",
      );
      for (const period of ["day", "month", "year", "range"] as const) {
        const report = await readProductSales({
          period,
          date: "2024-02-28",
          endDate: "2024-03-01",
        });
        const i = period === "day" ? 9 : period === "month" ? 27 : period === "year" ? 1 : 0;
        expect(report.comparison?.[i]).toMatchObject({ units: 7, amount: "67.89" });
        if (period === "range") expect(report.comparison?.[1]).toBeNull();
      }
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
      expect(report.categories).toEqual([{ id: 1, name: "测试分类", total: 4, available: 1 }]);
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
      await client.query("SET time_zone='+00:00'");
      await client.query("SET timestamp=unix_timestamp('2026-12-30 02:40:00')");
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.users,
        schema.afterSaleRequests,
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
      await client.query(
        "INSERT INTO users(id,name,enabled,created_at) VALUES(42,'Admin',1,now())",
      );
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time) VALUES (7,42,1,1234,'completed',now()),(8,1,1,1,'completed',now())",
      );
      expect(await readAccountSnapshot()).toEqual({
        registered: 4,
        admins: null,
        enabled: 3,
        disabled: 1,
      });
      await client.query("UPDATE admin_readers SET can_manage_administrators=1 WHERE user_id=42");
      expect((await readAccountSnapshot()).admins).toBe(1);
      const data = await readUserOverview();
      expect(data).toMatchObject({
        newUsers: 3,
        buyers: 2,
        repeat: 1,
        amount: "301.00",
      });
      expect(data.trend.reduce((n, v) => n + v.value, 0)).toBe(3);
      expect(data.amountRank.map((row) => row.id)).toEqual([1, 2]);
      expect(data.quantityRank.map((row) => row.id)).toEqual([2, 1]);
      expect(await readOrderQueue()).toContainEqual({ status: "pending_payment", count: 1 });
      await client.query(
        "UPDATE users SET created_at='2024-02-29 12:00:00',gender='female' WHERE id=1",
      );
      await client.query(
        "UPDATE orders SET payment_time='2024-02-29 15:59:59',created_at='2024-02-29 15:59:59' WHERE id=1",
      );
      await client.query(
        "UPDATE orders SET payment_time='2024-02-29 16:00:00',created_at='2024-02-29 16:00:00' WHERE id=2",
      );
      const day = await readOrderOverview("day", false, "2024-02-29");
      expect(day.current).toEqual({ amount: "200.00", orders: 1, units: 2 });
      expect(day.status).toEqual([]);
      expect(day.salesTrend).toHaveLength(24);
      expect(day.distribution).toHaveLength(24);
      expect(day.distribution[23]).toMatchObject({ label: "23:00", orders: 1, people: 1 });
      await client.query(
        "INSERT INTO orders(id,user_id,status,created_at) VALUES(31,1,'canceled','2024-02-29 00:22:00'),(32,1,'pending_payment','2024-03-01 00:11:00'),(33,2,'pending_payment','2024-03-01 00:59:59')",
      );

      expect(day.periodStatuses).toContainEqual({ status: "completed", count: 1 });
      const range = await readOrderOverview("range", false, "2024-02-29", "2024-03-01");
      expect(range.distribution[8]).toEqual({ label: "08:00", orders: 3, people: 2 });
      expect(range.distribution[9]).toMatchObject({ orders: 0, people: 0 });
      expect(range.distribution[0].orders).toBe(1);
      expect(range.current.amount).toBe("300.00");
      expect(range.salesTrend.map((row) => row.amount)).toEqual(["200.00", "100.00"]);
      await client.query("UPDATE users SET created_at='2023-02-28 04:00:00' WHERE id IN (2,42)");
      const customers = await readUserOverview("month", "2024-02-01");
      expect(customers.comparison?.slice(-2)).toEqual([1, null]);
      expect((await readUserOverview("year", "2024-01-01")).comparison?.[1]).toBe(1);
      expect((await readUserOverview("day", "2024-02-28")).comparison?.[12]).toBe(1);
      expect((await readUserOverview("range", "2024-02-28", "2024-03-01")).comparison).toEqual([
        1,
        null,
        0,
      ]);
      expect(customers).toMatchObject({ newUsers: 1, buyers: 1, amount: "200.00" });
      expect(customers.trend.at(-1)).toEqual({ key: "2024-02-29", value: 1 });
      await client.query("UPDATE admin_readers SET can_read_customers=0 WHERE user_id=42");
      await expect(readUserOverview()).rejects.toThrow();
      await expect(readAccountSnapshot()).rejects.toThrow();
    } finally {
      await client.end();
    }
  },
);
