import { expect, it, vi } from "vite-plus/test";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { drizzle } from "drizzle-orm/mysql2";
import mysql, { type RowDataPacket } from "mysql2/promise";
import type { Database } from "@/infrastructure/database";
import { OrderStatus } from "@/enums/order";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { hideOwnedOrder, orderHideActiveAfterSale, orderHideDenied } from "./hide";
import { readOrders, readOrder } from "./read";

function fixture(order?: { status: OrderStatus; hiddenAt: Date | null }, active = false) {
  const conditions: unknown[] = [];
  const forUpdate = vi.fn();
  const update = vi.fn();
  const tx = {
    select: vi.fn((fields: Record<string, unknown>) => ({
      from: () => ({
        where: (where: unknown) => {
          conditions.push(where);
          const rows = "status" in fields ? (order ? [order] : []) : active ? [{ id: 1 }] : [];
          const lock = (mode: string) => {
            forUpdate(mode);
            return Promise.resolve(rows);
          };
          return { for: lock, limit: () => ({ for: lock }) };
        },
      }),
    })),
    update: vi.fn(() => ({
      set: (value: unknown) => {
        update(value);
        return {
          where: (where: unknown) => {
            conditions.push(where);
            return Promise.resolve([{ affectedRows: 1 }]);
          },
        };
      },
    })),
  };
  const db = { transaction: vi.fn(async (fn: (db: typeof tx) => unknown) => fn(tx)) };
  return { db: db as unknown as Database, conditions, forUpdate, update, tx };
}

it("locks owner and eligibility before writing visibility only; no other order fields are mutated", async () => {
  const dialect = new MySqlDialect();
  for (const status of [OrderStatus.COMPLETED, OrderStatus.CANCELED]) {
    const f = fixture({ status, hiddenAt: null });
    expect((await hideOwnedOrder(f.db, 7, 9)).ok).toBe(true);
    expect(f.forUpdate.mock.calls).toEqual([["update"], ["update"]]);
    const owner = dialect.sqlToQuery(f.conditions[0] as Parameters<MySqlDialect["sqlToQuery"]>[0]);
    expect(owner.sql).toContain("user_id");
    expect(owner.params).toEqual([9, 7]);
    const change = dialect.sqlToQuery(f.conditions[2] as Parameters<MySqlDialect["sqlToQuery"]>[0]);
    expect(change.sql).toContain("buyer_hidden_at");
    expect(change.params).toContain(7);
    expect(change.params).toContain(OrderStatus.COMPLETED);
    expect(change.params).toContain(OrderStatus.CANCELED);
    expect(f.update).toHaveBeenCalledWith({
      buyerHiddenAt: expect.any(Date),
      updatedAt: expect.anything(),
    });
  }
});

it("blocks foreign, active, ineligible and invalid orders and makes repeated hide idempotent", async () => {
  const missing = fixture();
  expect(await hideOwnedOrder(missing.db, 7, 9)).toMatchObject({
    ok: false,
    error: orderHideDenied,
  });
  expect(missing.update).not.toHaveBeenCalled();
  for (const status of Object.values(OrderStatus).filter(
    (s) => s !== OrderStatus.COMPLETED && s !== OrderStatus.CANCELED,
  )) {
    const f = fixture({ status, hiddenAt: null });
    expect((await hideOwnedOrder(f.db, 7, 9)).ok).toBe(false);
    expect(f.update).not.toHaveBeenCalled();
  }
  const blocked = fixture({ status: OrderStatus.COMPLETED, hiddenAt: null }, true);
  expect(await hideOwnedOrder(blocked.db, 7, 9)).toMatchObject({
    ok: false,
    error: orderHideActiveAfterSale,
  });
  expect(blocked.update).not.toHaveBeenCalled();
  const hidden = fixture({ status: OrderStatus.COMPLETED, hiddenAt: new Date("2020-01-01") });
  expect((await hideOwnedOrder(hidden.db, 7, 9)).ok).toBe(true);
  expect(hidden.update).not.toHaveBeenCalled();
  expect((await hideOwnedOrder(hidden.db, 7, -1)).ok).toBe(false);
});

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "MySQL temporary-table fixture hides only eligible owner orders, preserves financial/detail records, and hides pagination/search rows",
  async () => {
    const connection = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client: connection, schema, mode: "default" });
      await temporaryTables(connection, schema.orders, schema.orderItems, schema.afterSaleRequests);
      await connection.query(
        "INSERT INTO orders (id,user_id,order_number,status,payable_amount,recipient_phone,created_at,updated_at) VALUES " +
          "(1,7,'COMPLETE','completed',10,'13900000000',NOW(),'2020-01-01 00:00:00')," +
          "(2,7,'CANCEL','canceled',11,'13900000000',NOW(),'2020-01-01 00:00:00')," +
          "(3,7,'ACTIVE','completed',12,'13900000000',NOW(),'2020-01-01 00:00:00')," +
          "(4,7,'PENDING','pending_delivery',13,'13900000000',NOW(),'2020-01-01 00:00:00')," +
          "(5,8,'FOREIGN','completed',14,'13900000000',NOW(),'2020-01-01 00:00:00')",
      );
      await connection.query(
        "INSERT INTO order_items (id,order_id,product_name) VALUES (1,1,'Fixture product'),(2,2,'Fixture product'),(3,3,'Fixture product'),(4,4,'Fixture product'),(5,5,'Fixture product')",
      );
      await connection.query(
        "INSERT INTO after_sale_requests (id,order_id,user_id,state) VALUES (1,3,7,'requested')",
      );
      expect((await hideOwnedOrder(db, 7, 5)).ok).toBe(false);
      expect((await hideOwnedOrder(db, 7, 4)).ok).toBe(false);
      expect(await hideOwnedOrder(db, 7, 3)).toMatchObject({
        ok: false,
        error: orderHideActiveAfterSale,
      });
      expect((await hideOwnedOrder(db, 7, 1)).ok).toBe(true);
      expect((await hideOwnedOrder(db, 7, 2)).ok).toBe(true);
      const [first] = await connection.query<RowDataPacket[]>("SELECT * FROM orders WHERE id=1");
      expect((await hideOwnedOrder(db, 7, 1)).ok).toBe(true);
      const [second] = await connection.query<RowDataPacket[]>("SELECT * FROM orders WHERE id=1");
      expect(second).toEqual(first);
      expect(first[0].buyer_hidden_at).toBeTruthy();
      expect(first[0].payable_amount).toBe("10.00");
      expect(first[0].status).toBe("completed");
      const visible = await readOrders(db, 7, { keyword: "Fixture product" });
      expect(visible.total).toBe(2);
      expect(visible.data.map((x) => x.id)).toEqual([4, 3]);
      expect(visible.data[1].afterSaleActive).toBe(true);
      expect((await readOrder(db, 7, 1))?.items[0].id).toBe(1);
      expect(await readOrder(db, 8, 1)).toBeNull();
      expect((await readOrders(db, 8)).total).toBe(1);
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS count FROM orders",
      );
      expect(rows[0].count).toBe(5);
      expect(
        (await connection.query<RowDataPacket[]>("SELECT COUNT(*) AS count FROM order_items"))[0][0]
          .count,
      ).toBe(5);
    } finally {
      await connection.end();
    }
  },
);
