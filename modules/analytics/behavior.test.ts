import { expect, it, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { analyticsPage, browserEvent } from "./event-schema";
import { recordBehavior, setAnalyticsConsent } from "./behavior";
import { readBehaviorReport } from "@/modules/admin/behavior-report";
import { purgeOldBehavior } from "./retention";

vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("仅允许商城非敏感路径和有效事件；拒绝伪造加购、超长停留", () => {
  expect(analyticsPage("/products/15/buy")).toBe("/products/15/buy");
  expect(analyticsPage("/search?q=private")).toBeNull();
  expect(analyticsPage("/orders")).toBe("/orders");
  expect(analyticsPage("/orders?status=private")).toBeNull();
  expect(analyticsPage("/orders/123")).toBeNull();
  expect(analyticsPage("/account/profile")).toBeNull();
  expect(
    browserEvent.safeParse({
      eventKey: randomUUID(),
      eventType: "add_to_cart",
      skuId: 1,
      quantity: 1,
    }).success,
  ).toBe(false);
  expect(
    browserEvent.safeParse({
      eventKey: randomUUID(),
      eventType: "dwell",
      page: "/",
      durationSeconds: 1000,
    }).success,
  ).toBe(false);
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "行为事件只允许同意客户、去重、汇总与撤回清除",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.users,
        schema.adminReaders,
        schema.customerBehaviorEvents,
        schema.products,
        schema.productSkus,
      );
      await client.query("ALTER TABLE customer_behavior_events ADD UNIQUE(user_id,event_key)");
      await client.query("INSERT INTO users(id,enabled,analytics_opt_in) VALUES(42,1,0),(43,1,1)");
      await client.query("INSERT INTO admin_readers(user_id,can_read_behavior) VALUES (42,1)");
      const event = { eventKey: randomUUID(), eventType: "page_view" as const, page: "/" };
      expect(await recordBehavior(42, event)).toBe(false);
      expect(await setAnalyticsConsent(true)).toBe(true);
      expect(await recordBehavior(42, event)).toBe(true);
      expect(await recordBehavior(42, event)).toBe(true);
      await recordBehavior(42, {
        eventKey: randomUUID(),
        eventType: "dwell",
        page: "/",
        durationSeconds: 25,
      });
      await recordBehavior(42, {
        eventKey: randomUUID(),
        eventType: "add_to_cart",
        skuId: 1,
        quantity: 2,
      });
      const report = await readBehaviorReport(42);
      expect(Number(report.summary.views)).toBe(1);
      expect(Number(report.summary.dwell)).toBe(25);
      expect(Number(report.summary.adds)).toBe(1);
      await client.query(
        "INSERT INTO customer_behavior_events(user_id,event_key,event_type,created_at) VALUES(43,'old','page_view',date_sub(now(),interval 31 day)),(43,'recent','page_view',date_sub(now(),interval 29 day))",
      );
      await purgeOldBehavior();
      const retained = await db.select().from(schema.customerBehaviorEvents);
      expect(retained).toHaveLength(4);
      expect(retained.map((row) => row.eventKey)).toContain("recent");
      expect(retained.map((row) => row.eventKey)).not.toContain("old");
      expect((await readBehaviorReport(42)).days).toBe(30);
      await client.query("DELETE FROM customer_behavior_events WHERE user_id=43");
      for (let i = 0; i < 23; i++)
        await recordBehavior(42, { eventKey: randomUUID(), eventType: "page_view", page: "/" });
      const first = await readBehaviorReport(42, 1),
        second = await readBehaviorReport(42, 2);
      expect(first.recentTotal).toBe(26);
      expect(first.recent).toHaveLength(20);
      expect(second.recent).toHaveLength(6);
      expect(first.recent.some((row) => second.recent.some((other) => other.id === row.id))).toBe(
        false,
      );
      expect((await readBehaviorReport(42, 999)).recentPage).toBe(2);
      await setAnalyticsConsent(false);
      expect((await db.select().from(schema.customerBehaviorEvents)).length).toBe(0);
    } finally {
      await client.end();
    }
  },
);
