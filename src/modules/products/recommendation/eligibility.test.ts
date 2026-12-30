import { expect, it, vi } from "vite-plus/test";
import type { Database } from "@/infrastructure/database";
import { eligibleRecommendationCandidates, eligibleRecommendationQuery } from "./eligibility";
import { rankRecommendations, type Candidate } from "./model";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import mysql from "mysql2/promise";

const candidate = (id: number, sales = 0): Candidate => ({
  id,
  productId: id,
  skuId: id * 10,
  productName: "Product " + id,
  fullName: "Old variant",
  skuName: "Old variant",
  price: "10.00",
  pictureUrl: "/old",
  stocks: 10,
  reviews: 0,
  categoryId: id,
  rootId: id,
  labels: [],
  sales,
  ageDays: 40,
});
const row = (productId: number, skuId: number) => ({
  productId,
  skuId,
  skuName: "Available",
  pictureUrl: "/new",
  stocks: 5,
  limits: null,
  attributeRevision: 2,
  price: "8.00",
  ordinaryPrice: "12.00",
  originalPrice: "15.00",
  flashItemId: 3,
  flashUnitPrice: "8.00",
  endsAt: 30000,
  serverNow: 1000,
});

it("filters before ranking, replaces a blocked lowest-price SKU and fills with another product", async () => {
  const execute = vi.fn().mockResolvedValue([[row(2, 21), row(3, 30)]]);
  const db = { execute } as unknown as Database;
  const original = [candidate(1, 500), candidate(2, 100), candidate(3)];
  const eligible = await eligibleRecommendationCandidates(db, original, 7);
  const ranked = rankRecommendations(eligible, [], undefined, undefined, [], 2);
  expect(ranked.map((r) => r.productId)).toEqual([2, 3]);
  expect(ranked[0]).toMatchObject({
    skuId: 21,
    skuName: "Available",
    price: "8.00",
    flashItemId: 3,
  });
  expect(original[1].skuId).toBe(20);
  expect(execute).toHaveBeenCalledTimes(1);
  expect(Object.keys(ranked[0])).not.toContain("userId");
});

// All tables in this SQL fixture are synthetic CTEs; no actual user/commerce
// data reads or mutations, and the connection is read-only.
it.skipIf(!process.env.TEST_RECOMMEND_ELIGIBILITY_URL)(
  "MySQL query: account quota, alternate SKU, remaining stock, stale quote, released allocations, guest",
  async () => {
    const uri = new URL(process.env.TEST_RECOMMEND_ELIGIBILITY_URL!);
    expect(["127.0.0.1", "localhost", "::1"]).toContain(uri.hostname);
    const conn = await mysql.createConnection({ uri: uri.toString() });
    const dialect = new MySqlDialect();
    const fixture = `
products AS (
  SELECT 1 id,1 enabled,NULL launch_status,NULL launch_starts_at
  UNION ALL SELECT 2,1,NULL,NULL UNION ALL SELECT 3,1,NULL,NULL
  UNION ALL SELECT 4,1,NULL,NULL UNION ALL SELECT 5,1,NULL,NULL
  UNION ALL SELECT 6,1,NULL,NULL UNION ALL SELECT 7,1,NULL,NULL
  UNION ALL SELECT 8,1,NULL,NULL
), product_skus AS (
  SELECT 10 id,1 product_id,'flash' name,'/a' picture_url,10.00 price,NULL original_price,10 stocks,NULL limits,1 attribute_revision,NULL translations,NULL deleted_at
  UNION ALL SELECT 20,2,'flash','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 21,2,'ordinary','/b',12,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 30,3,'sold out flash','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 40,4,'cart full','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 50,5,'stale quote','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 60,6,'released','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 70,7,'ordinary','/a',10,NULL,10,NULL,1,NULL,NULL
  UNION ALL SELECT 80,8,'cart limit','/a',10,NULL,10,1,1,NULL,NULL
  UNION ALL SELECT 81,8,'deleted cheap','/gone',1,NULL,99,NULL,1,NULL,UTC_TIMESTAMP(3)
), product_customization_configs AS (
  SELECT 0 product_id, NULL published_revision
), cart_items AS (
  SELECT 7 user_id,40 sku_id,1 quantity,'' line_key,4 flash_item_id,5.00 flash_unit_price,1 attribute_revision
  UNION ALL SELECT 7,50,1,'',99,5,1
  UNION ALL SELECT 7,80,1,'',NULL,NULL,1
), flash_sale_items AS (
  SELECT 10 sku_id,1 id,5.00 price,10 capacity,1 reserved,1 per_user_limit,1 session_id
  UNION ALL SELECT 20,2,5,10,1,1,1
  UNION ALL SELECT 30,3,5,1,1,NULL,1
  UNION ALL SELECT 40,4,5,10,0,1,1
  UNION ALL SELECT 50,5,5,10,0,2,1
  UNION ALL SELECT 60,6,5,10,1,1,1
), flash_sale_sessions AS (
  SELECT 1 id,1 enabled,UTC_TIMESTAMP(3)-INTERVAL 1 HOUR starts_at,UTC_TIMESTAMP(3)+INTERVAL 1 HOUR ends_at
), flash_sale_allocations AS (
  SELECT 1 item_id,7 user_id,1 quantity,NULL released_at
  UNION ALL SELECT 2,7,1,NULL
  UNION ALL SELECT 6,7,1,UTC_TIMESTAMP(3)
),`;
    async function query(userId: number) {
      const statement = dialect.sqlToQuery(
        eligibleRecommendationQuery([1, 2, 3, 4, 5, 6, 7, 8], userId),
      );
      const [rows] = await conn.execute(
        statement.sql.replace(/WITH variants/, "WITH " + fixture + " variants"),
        statement.params as number[],
      );
      return new Map(
        (rows as { productId: number; skuId: number }[]).map((r) => [
          Number(r.productId),
          Number(r.skuId),
        ]),
      );
    }
    try {
      await conn.query("SET SESSION TRANSACTION READ ONLY");
      expect(await query(7)).toEqual(
        new Map([
          [2, 21],
          [6, 60],
          [7, 70],
        ]),
      );
      expect(await query(8)).toEqual(
        new Map([
          [1, 10],
          [2, 20],
          [4, 40],
          [5, 50],
          [6, 60],
          [7, 70],
          [8, 80],
        ]),
      );
      expect(await query(0)).toEqual(await query(8));
    } finally {
      await conn.end();
    }
  },
);
