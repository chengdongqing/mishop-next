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
it("动态详情标签浏览归入商品根路径，不保存自定义路径或私密参数", () => {
  const path = "/products/207/section-e83371ae-642a-40d0-ab08-4f07776884ab";
  expect(analyticsPage(path)).toBe("/products/207");
  for (const eventType of ["page_view", "product_click", "search_result_click", "dwell"] as const) {
    const result = browserEvent.safeParse({
      eventKey: randomUUID(),
      eventType,
      page: path,
      ...(eventType === "dwell" ? { durationSeconds: 8 } : {}),
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.page).toBe("/products/207");
  }
  const ref = "p".repeat(100),
    slug = "s".repeat(64);
  expect(analyticsPage("/products/" + ref + "/" + slug)).toBe("/products/" + ref);
  const wide = browserEvent.safeParse({
    eventKey: randomUUID(),
    eventType: "page_view",
    page: "/products/" + ref + "/" + slug,
  });
  expect(wide.success).toBe(true);
  if (wide.success) expect(wide.data.page).toBe("/products/" + ref);
  for (const bad of [
    path + "?private=123",
    path + "#private",
    "/products/207/private/path",
    "/products/207/__draft",
    "/products/207/UPPER",
    "/products/207/" + "s".repeat(65),
  ]) {
    expect(analyticsPage(bad)).toBeNull();
    expect(
      browserEvent.safeParse({ eventKey: randomUUID(), eventType: "page_view", page: bad }).success,
    ).toBe(false);
  }
  for (const old of [
    "/products/207",
    "/products/207/buy",
    "/products/207/specs",
    "/products/207/reviews",
  ])
    expect(analyticsPage(old)).toBe(old);
});
it("搜索事件只允许固定无参数路径、不接受原始关键词", () => {
  const event = { eventKey: randomUUID(), eventType: "search", page: "/search" };
  expect(browserEvent.safeParse(event).success).toBe(true);
  expect(browserEvent.safeParse({ ...event, q: "private" }).success).toBe(false);
  expect(browserEvent.safeParse({ ...event, page: "/search?q=private" }).success).toBe(false);
});
it("搜索结果商品点击仅允许规范商品目标，不含关键词或来源参数", () => {
  const event = {
    eventKey: randomUUID(),
    eventType: "search_result_click",
    page: "/products/sample/buy",
  };
  expect(browserEvent.safeParse(event).success).toBe(true);
  expect(browserEvent.safeParse({ ...event, queryHash: "private" }).success).toBe(false);
  expect(browserEvent.safeParse({ ...event, page: "/products/sample?q=private" }).success).toBe(
    false,
  );
  expect(browserEvent.safeParse({ ...event, page: "/search" }).success).toBe(false);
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
      await client.query(
        "INSERT INTO admin_readers(user_id,can_read_behavior,can_read_customers) VALUES (42,1,1)",
      );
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
      const [clock] = await client.query<import("mysql2/promise").RowDataPacket[]>(
        "select date_format(date_add(utc_timestamp(),interval 8 hour),'%Y-%m-%d') as today",
      );
      const selection = { period: "day" as const, date: String(clock[0].today) };
      await expect(readBehaviorReport(undefined, 1, selection)).rejects.toThrow();
      await client.query("UPDATE admin_readers SET can_read_overview=1 WHERE user_id=42");
      await client.query(
        "INSERT INTO products(id,name,slug,enabled) VALUES(1,'测试商品','sample',1)",
      );
      for (const page of ["/products/1", "/products/sample/buy", "/products/sample/reviews"])
        await recordBehavior(42, { eventKey: randomUUID(), eventType: "product_click", page });
      // One search-specific click is counted as one ordinary reporting click as well.
      await recordBehavior(42, {
        eventKey: randomUUID(),
        eventType: "search_result_click",
        page: "/products/sample/buy",
      });
      // Anchor fixture timestamps to the MySQL calendar, independent of the test host time zone.
      await client.query(
        "UPDATE customer_behavior_events SET created_at=date_sub(date(date_add(utc_timestamp(),interval 8 hour)),interval 8 hour) WHERE user_id=42",
      );
      const overview = await readBehaviorReport(undefined, 1, selection);
      expect(overview.clicks).toEqual([
        { key: "id:1", label: "测试商品", value: 4, href: "/products/sample/buy" },
      ]);
      expect(Number(overview.summary.clicks)).toBe(4);
      await client.query("UPDATE products SET enabled=0 WHERE id=1");
      expect((await readBehaviorReport(undefined, 1, selection)).clicks[0].href).toBeUndefined();
      await client.query("DELETE FROM products WHERE id=1");
      expect(
        (await readBehaviorReport(undefined, 1, selection)).clicks.every((row) => !row.href),
      ).toBe(true);
      expect(overview.trend.reduce((n, r) => n + r.value, 0)).toBe(24);
      expect(Number(overview.summary.visits)).toBe(1);
      expect(Number(overview.pages[0].views)).toBe(24);
      expect(
        (await readBehaviorReport(undefined, 1, { period: "day", date: "2001-01-01" })).trend,
      ).toEqual([]);
      await setAnalyticsConsent(false);
      expect((await db.select().from(schema.customerBehaviorEvents)).length).toBe(0);
    } finally {
      await client.end();
    }
  },
);
