import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readCustomers, readCustomer, searchCustomerOptions } from "./customers";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "客户查询按有效成交汇总、过滤，校验权限并脱敏",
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
        schema.shippingAddresses,
        schema.customerLoginEvents,
        schema.customerStatusEvents,
      );
      await client.query("INSERT INTO admin_readers(user_id,can_read_customers) VALUES (42,1)");
      await client.query(
        "INSERT INTO users(id,name,phone,created_at) VALUES (1,'甲','13800000001',current_date),(2,'乙','13800000002',date_sub(current_date, interval 40 day)),(3,'丙','13800000003',current_date)",
      );
      await client.query(
        "INSERT INTO orders(id,user_id,products_count,payable_amount,status,payment_time,created_at) VALUES (1,1,2,100,'completed',NOW(),NOW()),(2,1,1,50,'pending_shipping',NOW(),NOW()),(3,1,4,400,'canceled',NOW(),NOW()),(4,2,1,200,'pending_payment',NULL,NOW())",
      );
      const result = await readCustomers(1, {
        keyword: "",
        filter: "all",
        sort: "amount",
        direction: "desc",
      });
      expect(result.total).toBe(3);
      expect(result.rows[0]).toMatchObject({
        id: 1,
        paidCount: 2,
        amount: "150.00",
        phone: "138****0001",
      });
      expect(Number(result.summary.buyers)).toBe(1);
      expect(Number(result.summary.repeat)).toBe(1);
      expect(Number(result.summary.new)).toBe(2);
      expect(
        (
          await readCustomers(1, {
            keyword: "0001",
            filter: "repeat",
            sort: "orders",
            direction: "desc",
          })
        ).total,
      ).toBe(1);
      const detail = await readCustomer(1);
      expect(detail?.summary).toMatchObject({ count: 2, amount: "150.00" });
      expect(detail?.recent).toHaveLength(3);
      expect(detail).not.toHaveProperty("password");
      expect(await searchCustomerOptions("13800000001")).toEqual([
        { id: 1, name: "甲", phone: "138****0001" },
      ]);
      expect(await searchCustomerOptions("甲")).toHaveLength(1);
      await client.query("UPDATE admin_readers SET can_read_customers=0");
      await expect(searchCustomerOptions("甲")).rejects.toThrow();
      await expect(readCustomer(1)).rejects.toThrow();
    } finally {
      await client.end();
    }
  },
);
