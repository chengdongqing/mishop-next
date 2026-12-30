import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { temporaryTables } from "@/tests/temporary-tables";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { requireCatalogReader } from "./catalog";
import { readProductSearchTrend } from "./search-trend";
vi.mock("./catalog", () => ({ requireCatalogReader: vi.fn() }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("next/navigation", () => ({
  forbidden: () => {
    throw Error("forbidden");
  },
}));
const grant = (overview: boolean, behavior: boolean) =>
  vi
    .mocked(requireCatalogReader)
    .mockResolvedValue({ canReadOverview: overview, canReadBehavior: behavior } as Awaited<
      ReturnType<typeof requireCatalogReader>
    >);
it("搜索趋势需要同时拥有运营总览及行为分析权限", async () => {
  for (const [overview, behavior] of [
    [false, true],
    [true, false],
  ]) {
    grant(overview, behavior);
    await expect(readProductSearchTrend({ period: "day", date: "2026-01-01" })).rejects.toThrow(
      "forbidden",
    );
  }
  expect(getDatabase).not.toHaveBeenCalled();
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "搜索趋势使用实际事件、保留范围内零值，不把旧页面浏览冒充历史搜索",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" }) as unknown as ReturnType<
        typeof getDatabase
      >;
      vi.mocked(getDatabase).mockReturnValue(db);
      grant(true, true);
      await temporaryTables(client, schema.customerBehaviorEvents);
      const day = (offset: number) =>
        new Date(Date.now() + 8 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
      await client.query(
        "INSERT INTO customer_behavior_events(event_type,page,created_at) VALUES ('page_view','/search',date_sub(now(),interval 7 day))",
      );
      expect(
        await readProductSearchTrend({ period: "range", date: day(-7), endDate: day(0) }),
      ).toEqual({ points: [] });
      await client.query(
        "INSERT INTO customer_behavior_events(event_type,page,created_at) VALUES ('search','/search',date_sub(now(),interval 3 day)),('search','/search',date_sub(now(),interval 1 day)),('search','/search',date_sub(now(),interval 1 day)),('page_view','/search',date_sub(now(),interval 1 day)),('search','/search',date_sub(now(),interval 31 day))",
      );
      const { points } = await readProductSearchTrend({
        period: "range",
        date: day(-7),
        endDate: day(0),
      });
      expect(points).toEqual([
        { key: day(-3), value: 1 },
        { key: day(-2), value: 0 },
        { key: day(-1), value: 2 },
        { key: day(0), value: 0 },
      ]);
    } finally {
      await client.end();
    }
  },
);
