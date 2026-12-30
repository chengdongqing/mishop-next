import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { expect, it } from "vite-plus/test";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import * as schema from "@/lib/schema";
import { liveCandidateQuery, recommendProducts, signalQuery } from "./read";
import { buildSignals } from "./model";
it.skipIf(!process.env.TEST_RECOMMEND_DATABASE_URL)(
  "actual MySQL aggregate privacy, contextual rankings, deduped sellable SKU and hot query counts",
  async () => {
    const uri = new URL(process.env.TEST_RECOMMEND_DATABASE_URL!);
    expect(uri.hostname).toBe("127.0.0.1");
    expect(uri.pathname).toBe("/mishop_recommend_fixture");
    expect(uri.port).not.toBe("3306");
    const pool = mysql.createPool({ uri: uri.toString(), connectionLimit: 4 });
    const queries: string[] = [];
    const db = drizzle({
      client: pool,
      schema,
      mode: "default",
      logger: {
        logQuery(q) {
          queries.push(q);
        },
      },
    });
    try {
      // Purchase pair 10000/10001 has exactly three distinct real buyers, while
      // 10000/10002 only has two buyers despite repeated distinct orders.
      const [raw] = await db.execute(signalQuery);
      const signals = buildSignals(raw as unknown as Parameters<typeof buildSignals>[0]);
      expect(signals.pairs.get(10000)?.get(10001)).toBe(3);
      expect(signals.pairs.get(10000)?.has(10002)).toBeFalsy();
      expect(signals.pairs.get(10000)?.has(10003)).toBeFalsy(); // simulated payments
      expect(signals.pairs.get(10000)?.has(10004)).toBeFalsy(); // canceled/refunded
      expect(Object.keys((raw as unknown as object[])[0]).sort()).toEqual([
        "anchor",
        "buyers",
        "candidate",
        "kind",
      ]);
      const [plans] = await db.execute(sql`EXPLAIN ${signalQuery}`);
      const [skuPlan] = await db.execute(
        sql`EXPLAIN ${liveCandidateQuery([10000, 10001, 10002, 10005, 10006])}`,
      );
      console.info("Signal plan", plans);
      console.info("Live eligibility plan", skuPlan);
      queries.length = 0;
      const contextual = await recommendProducts(db, 10, {
        productIds: [10000],
        excludeProductIds: [10003],
      });
      expect(contextual[0].productId).toBe(10001);
      expect(
        contextual.some((p) => [10000, 10003, 10005, 10006, 10007, 10008].includes(p.productId)),
      ).toBe(false);
      expect(contextual[0]).toMatchObject({
        skuName: "Cheap",
        price: "9.00",
        stocks: 2,
        attributeRevision: 1,
        reviews: 1,
      });
      expect(new Set(contextual.map((p) => p.productId)).size).toBe(contextual.length);
      expect(Object.keys(contextual[0])).not.toContain("buyers");
      expect(Object.keys(contextual[0])).not.toContain("labels");
      const coldQueries = queries.length;
      const warm = await recommendProducts(db, 10, {
        productIds: [10000],
        excludeProductIds: [10003],
      });
      expect(warm.map((p) => p.productId)).toEqual(contextual.map((p) => p.productId));
      const english = await recommendProducts(
        db,
        10,
        { productIds: [10000], excludeProductIds: [10003] },
        undefined,
        "en",
      );
      expect(english[0]).toMatchObject({
        productId: 10001,
        skuId: contextual[0].skuId,
        productName: "Localized speaker",
        skuName: "Localized cheap",
        fullName: "Localized speaker Localized cheap",
      });
      const warmQueries = queries.length - coldQueries;
      expect(coldQueries).toBeLessThanOrEqual(10);
      expect(warmQueries).toBe(0);
      const before = queries.length;
      await Promise.all(Array.from({ length: 100 }, () => recommendProducts(db, 10, {})));
      const concurrentQueries = queries.length - before;
      expect(concurrentQueries).toBeLessThanOrEqual(5);
      console.info(
        "context cold SQL",
        coldQueries,
        "warm SQL",
        warmQueries,
        "100 concurrent cold-start requests SQL",
        concurrentQueries,
      );
      const cold = await recommendProducts(db, 20, {});
      expect(cold.length).toBe(20);
      expect(new Set(cold.map((p) => p.productId)).size).toBe(20);
      const [categoryRows] = await pool.query<RowDataPacket[]>(
        "SELECT category_id FROM products WHERE id IN (?)",
        [cold.map((p) => p.productId)],
      );
      expect(new Set(categoryRows.map((r) => r.category_id)).size).toBeGreaterThanOrEqual(4);
      // The display cache must not mask a real eligibility change beyond its 1s TTL.
      await pool.query("UPDATE product_skus SET stocks=0 WHERE product_id=10001");
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(
        (await recommendProducts(db, 10, { productIds: [10000] })).some(
          (p) => p.productId === 10001,
        ),
      ).toBe(false);
      const [reviewBefore] = await db.execute(
        sql`EXPLAIN SELECT product_id,COUNT(*) FROM product_reviews WHERE product_id IN (10001,10002,300,400) AND visible=1 AND rating>=3 GROUP BY product_id`,
      );
      await pool.query(
        execFileSync(
          "bash",
          [
            "-c",
            "source tests/scripts/legacy-migration-fixture.sh && legacy_migration 041-recommendation-review-index.sql",
          ],
          { encoding: "utf8" },
        ),
      );
      await pool.query("ANALYZE TABLE product_reviews");
      const [reviewAfter] = await db.execute(
        sql`EXPLAIN SELECT product_id,COUNT(*) FROM product_reviews WHERE product_id IN (10001,10002,300,400) AND visible=1 AND rating>=3 GROUP BY product_id`,
      );
      if (process.env.RECOMMEND_REPORT_FILE)
        await writeFile(
          process.env.RECOMMEND_REPORT_FILE,
          JSON.stringify(
            {
              coldQueries,
              warmQueries,
              concurrentQueries,
              coldCount: cold.length,
              coldCategories: [...new Set(categoryRows.map((r) => r.category_id))],
              firstProduct: contextual[0].productId,
              signalPlan: plans,
              skuPlan,
              reviewBefore,
              reviewAfter,
            },
            null,
            2,
          ),
        );
    } finally {
      await pool.end();
    }
  },
  30000,
);
