import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { temporaryTables } from "@/tests/temporary-tables";
import {
  requestAfterSale,
  requestAdminAfterSale,
  changeAfterSale,
  adminAfterSales,
} from "./service";
import { fulfillOrder } from "@/modules/admin/fulfillment";
const mock = vi.hoisted(() => ({ actor: 3 }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => mock.actor }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "售后权限、整单申请、重复申请与退款/退货状态流转",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.users,
        schema.orders,
        schema.afterSaleRequests,
        schema.afterSaleEvents,
        schema.adminReaders,
        schema.orderEvents,
        schema.orderFulfillmentEvents,
      );
      await client.query("INSERT INTO users(id,enabled) VALUES(3,1),(4,1)");
      await client.query(
        "INSERT INTO orders(id,user_id,status,payment_time,payable_amount) VALUES(1,3,'pending_packing',now(),123),(2,3,'completed',now(),456),(3,4,'completed',now(),789)",
      );
      await client.query(
        "INSERT INTO admin_readers(user_id,can_review_returns,can_receive_returns) VALUES(7,1,1)",
      );
      expect((await requestAfterSale({ orderId: 3, reason: "不是我的订单" })).ok).toBe(false);
      const first = await requestAfterSale({ orderId: 1, reason: "测试取消" });
      expect(first.ok).toBe(true);
      if (!first.ok) throw Error(first.error);
      expect((await requestAfterSale({ orderId: 1, reason: "重复申请" })).ok).toBe(false);
      expect(
        (await changeAfterSale({ requestId: first.data, action: "approve", note: "无权处理" })).ok,
      ).toBe(false);
      mock.actor = 7;
      expect((await fulfillOrder({ id: 1, action: "pack" })).ok).toBe(false);
      expect(
        (await changeAfterSale({ requestId: first.data, action: "approve", note: "同意申请" })).ok,
      ).toBe(true);
      expect(
        (await changeAfterSale({ requestId: first.data, action: "approve", note: "重复审批" })).ok,
      ).toBe(false);
      mock.actor = 3;
      const second = await requestAfterSale({ orderId: 2, reason: "测试退货" });
      if (!second.ok) throw Error(second.error);
      mock.actor = 7;
      expect(
        (await changeAfterSale({ requestId: second.data, action: "approve", note: "同意退回" })).ok,
      ).toBe(true);
      mock.actor = 4;
      expect(
        (
          await changeAfterSale({
            requestId: second.data,
            action: "ship-return",
            company: "测试",
            tracking: "DEMO001",
          })
        ).ok,
      ).toBe(false);
      mock.actor = 3;
      expect(
        (
          await changeAfterSale({
            requestId: second.data,
            action: "ship-return",
            company: "测试",
            tracking: "DEMO001",
          })
        ).ok,
      ).toBe(true);
      mock.actor = 7;
      expect(
        (
          await changeAfterSale({
            requestId: second.data,
            action: "receive-return",
            note: "确认收到测试退货",
          })
        ).ok,
      ).toBe(true);
      const requests = await db.select().from(schema.afterSaleRequests);
      expect(requests.map((r) => [r.kind, r.state, r.amount])).toEqual([
        ["refund", "refund_pending", "123.00"],
        ["return_refund", "refund_pending", "456.00"],
      ]);
      expect((await db.select().from(schema.afterSaleEvents)).length).toBe(6);
      const result = await adminAfterSales(3, { keyword: "测试退货", state: "refund_pending" });
      expect(result.total).toBe(1);
      expect(result.current).toBe(1);
      expect(result.rows[0].request.id).toBe(second.data);
      expect(result.events[second.data]?.length).toBe(4);
      // A customer or read-only operator cannot create an admin request.
      mock.actor = 4;
      expect((await requestAdminAfterSale({ orderId: 3, reason: "无权限" })).ok).toBe(false);
      mock.actor = 7;
      expect((await requestAdminAfterSale({ orderId: 3, reason: "无订单查看权限" })).ok).toBe(
        false,
      );
      await client.query("UPDATE admin_readers SET can_read_orders=1 WHERE user_id=7");
      const adminRequest = await requestAdminAfterSale({ orderId: 3, reason: "示例售后" });
      expect(adminRequest.ok).toBe(true);
      if (!adminRequest.ok) throw Error(adminRequest.error);
      expect((await requestAdminAfterSale({ orderId: 3, reason: "重复申请" })).ok).toBe(false);
      const scoped = await adminAfterSales(1, { keyword: "", orderId: 3 });
      expect(scoped.total).toBe(1);
      expect(scoped.rows[0].request).toMatchObject({
        userId: 4,
        amount: "789.00",
        kind: "return_refund",
        state: "requested",
      });
      expect(scoped.events[adminRequest.data]?.[0]).toMatchObject({
        actorType: "admin",
        actorId: 7,
        next: "requested",
      });
      const unchanged = await db.select().from(schema.orders);
      expect(unchanged.find((x) => x.id === 3)?.status).toBe("completed");
    } finally {
      await client.end();
    }
  },
);
