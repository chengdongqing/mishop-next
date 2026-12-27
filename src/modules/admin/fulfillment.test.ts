import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { fulfillOrder } from "./fulfillment";

vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "履约校验权限、付款、状态、重复提交与审计事务",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.orders,
        schema.orderItems,
        schema.afterSaleRequests,
        schema.orderEvents,
        schema.orderFulfillmentEvents,
      );
      await client.query("INSERT INTO admin_readers(user_id,can_fulfill_orders) VALUES (42,0)");
      await client.query(
        "INSERT INTO orders(id,status,payment_time) VALUES (1,'pending_packing',NOW()),(2,'pending_packing',NULL),(3,'pending_packing',NOW())",
      );
      await client.query("INSERT INTO order_events(order_id) VALUES (1),(2),(3)");
      expect((await fulfillOrder({ id: 1, action: "pack" })).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_fulfill_orders=1");
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "顺丰", tracking: "SF12345" })).ok,
      ).toBe(false);
      expect((await fulfillOrder({ id: 2, action: "pack" })).ok).toBe(false);
      expect((await fulfillOrder({ id: 1, action: "pack" })).ok).toBe(true);
      expect((await fulfillOrder({ id: 1, action: "pack" })).ok).toBe(false);
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "顺丰", tracking: "SF12345" })).ok,
      ).toBe(false);
      await client.query("UPDATE admin_readers SET can_fulfill_orders=0,can_ship_orders=1");
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "", tracking: "SF12345" })).ok,
      ).toBe(false);
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "顺丰", tracking: "SF12345" })).ok,
      ).toBe(false);
      await client.query(
        "UPDATE orders SET recipient_name='示例收件人',recipient_phone='13800000001',recipient_address='示例地址' WHERE id=1",
      );
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "顺丰", tracking: "SF12345" })).ok,
      ).toBe(true);
      expect(
        (await fulfillOrder({ id: 1, action: "ship", company: "顺丰", tracking: "SF12345" })).ok,
      ).toBe(false);
      const [row] = await db
        .select()
        .from(schema.orders)
        .where((await import("drizzle-orm")).eq(schema.orders.id, 1));
      expect(row).toMatchObject({
        status: "pending_delivery",
        expressCompany: "顺丰",
        expressNumber: "SF12345",
      });
      const logs = await db
        .select()
        .from(schema.orderFulfillmentEvents)
        .orderBy(schema.orderFulfillmentEvents.id);
      expect(logs.map((log) => [log.actorId, log.previousStatus, log.nextStatus])).toEqual([
        [42, "pending_packing", "pending_shipping"],
        [42, "pending_shipping", "pending_delivery"],
      ]);
      await client.query("DROP TEMPORARY TABLE order_fulfillment_events");
      // 用不可写审计结构制造失败，验证状态与事件一同回滚。
      await client.query("CREATE TEMPORARY TABLE order_fulfillment_events (id INT PRIMARY KEY)");
      await client.query("UPDATE admin_readers SET can_fulfill_orders=1");
      await expect(fulfillOrder({ id: 3, action: "pack" })).rejects.toThrow();
      const [unchanged] = await db
        .select()
        .from(schema.orders)
        .where((await import("drizzle-orm")).eq(schema.orders.id, 3));
      expect(unchanged.status).toBe("pending_packing");
      const [event] = await db
        .select()
        .from(schema.orderEvents)
        .where((await import("drizzle-orm")).eq(schema.orderEvents.orderId, 3));
      expect(event.packingAt).toBeNull();
    } finally {
      await client.end();
    }
  },
);

it("local simulated native order cannot be packed or shipped even after payment or future environment change", async () => {
  for (const raw of [
    { v: 1, printStatus: "verified" },
    { v: 1, printStatus: "blocked", reason: "source_resolution" },
    { bad: true },
  ]) {
    for (const action of ["pack", "ship"] as const) {
      const q = vi
        .fn()
        .mockResolvedValueOnce([{ allowed: true }])
        .mockResolvedValueOnce([
          {
            status: action === "pack" ? "pending_packing" : "pending_shipping",
            paymentTime: new Date(),
            paymentReference: "synthetic-local-reference",
          },
        ])
        .mockResolvedValueOnce([{ customization: { production: { localTest: raw } } }]);
      const tx = {
        select: vi.fn(() => ({ from: () => ({ where: () => ({ for: q }) }) })),
        update: vi.fn(),
        insert: vi.fn(),
      };
      vi.mocked(getDatabase).mockReturnValue({
        transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(tx),
      } as unknown as ReturnType<typeof getDatabase>);
      const result = await fulfillOrder(
        action === "pack"
          ? { id: 1, action }
          : { id: 1, action, company: "Fixture", tracking: "TEST123" },
      );
      expect(result).toEqual({ ok: false, error: "本地模拟定制订单不能真实履约或印刷" });
      expect(tx.update).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
    }
  }
});
