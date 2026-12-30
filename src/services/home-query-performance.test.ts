import { expect, it, vi } from "vite-plus/test";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { readLiveCommerce } from "./live-catalog-commerce";
import { findHotProductNames } from "@/modules/products/read";
import { PUBLIC_TAGS, expirePublicTags } from "@/modules/storefront/public-cache";

const entries = new Map<string, { value: unknown; tags: string[] }>();
vi.mock("next/cache", () => ({
  unstable_cache:
    (read: () => Promise<unknown>, key: string[], options: { tags: string[] }) => async () => {
      const id = JSON.stringify(key);
      if (entries.has(id)) return entries.get(id)!.value;
      const value = await read();
      entries.set(id, { value, tags: options.tags });
      return value;
    },
  updateTag: (tag: string) => {
    for (const [key, value] of entries) if (value.tags.includes(tag)) entries.delete(key);
  },
}));

it.skipIf(!process.env.TEST_HOME_QUERY_DATABASE_URL)(
  "真实 MySQL：一百个重叠展示查询共享一次 SQL，热门搜索缓存稳定并在失效后读取新数据",
  async () => {
    const uri = new URL(process.env.TEST_HOME_QUERY_DATABASE_URL!);
    // This fixture mutates synthetic rows only in the explicitly named disposable DB.
    expect(uri.hostname).toBe("127.0.0.1");
    expect(uri.pathname).toBe("/mishop_home_query_fixture");
    const pool = mysql.createPool({ uri: uri.toString(), connectionLimit: 1 });
    const previous = globalThis.mishopDatabase;
    try {
      entries.clear();
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("DATABASE_URL", uri.toString());
      const calls: string[] = [];
      globalThis.mishopDatabase = drizzle({
        client: pool,
        schema,
        mode: "default",
        logger: {
          logQuery(sql) {
            calls.push(sql);
          },
        },
      });
      // No dependency on seeds: these high IDs are synthetic and populated by the fixture script.
      const a = 10000,
        b = 10001,
        c = 10002,
        disabled = 10003;
      const missing = 2000000;
      const rows = await Promise.all(
        Array.from({ length: 100 }, (_, i) =>
          readLiveCommerce(i % 2 ? [a, b, disabled] : [b, c, missing]),
        ),
      );
      expect(rows[0].map((x) => x.id)).toEqual([b, c]);
      expect(rows[1].map((x) => x.id)).toEqual([a, b]);
      expect(rows[0]).toMatchObject([
        { availability: "sold-out" },
        { availability: "unconfigured" },
      ]);
      expect(rows[1][0]).toMatchObject({ availability: "available", price: "10.00" });
      expect(calls.length).toBe(1);
      await readLiveCommerce([a, b, c, missing, disabled]);
      expect(calls.length).toBe(1);
      console.info("100 concurrent and one warm call: 1 SQL total");
      await pool.query("UPDATE products SET price=12 WHERE id=?", [a]);
      await pool.query("UPDATE product_skus SET stocks=0 WHERE product_id=?", [a]);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(await readLiveCommerce([a])).toMatchObject([
        { price: "12.00", availability: "sold-out" },
      ]);
      expect(calls.length).toBe(2);
      calls.length = 0;
      await pool.query(
        "CREATE TEMPORARY TABLE customer_behavior_events (event_type varchar(24), page varchar(160), created_at timestamp)",
      );
      const first = await findHotProductNames();
      const second = await findHotProductNames();
      expect(second).toEqual(first);
      expect(calls.length).toBe(1);
      await pool.query(
        "INSERT INTO customer_behavior_events (event_type,page,created_at) VALUES ('product_click',?,now())",
        ["/products/" + a],
      );
      expect(await findHotProductNames()).toEqual(first);
      expect(calls.length).toBe(1);
      expirePublicTags([PUBLIC_TAGS.hotNames]);
      const latest = await findHotProductNames();
      const [product] = await pool.query<RowDataPacket[]>("SELECT name FROM products WHERE id=?", [
        a,
      ]);
      expect(latest[0]).toEqual(product[0].name);
      expect(calls.length).toBe(2);
      console.info("hot names: 1 SQL for repeated reads, one new SQL after event invalidation");
      await expect(readLiveCommerce([NaN])).rejects.toThrow("Invalid");
      await expect(readLiveCommerce(Array(1001).fill(1))).rejects.toThrow("Invalid");
    } finally {
      globalThis.mishopDatabase = previous;
      await pool.end();
      vi.unstubAllEnvs();
    }
  },
  15000,
);
