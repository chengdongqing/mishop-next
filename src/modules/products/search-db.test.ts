import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { searchProducts, findSearchFacets } from "./read";
import { ProductOrderBy } from "@/enums/product";
import { getRedis } from "@/infrastructure/redis";
import { SEARCH_KEYS, parseGeneration, generationKeys } from "./redis-search-index";
import { invalidateCatalogSearch } from "./search-revision";
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
const raw = process.env.EMPTY_CHECKOUT_DATABASE_URL;
it.skipIf(process.env.MISHOP_PRODUCT_SEARCH_FIXTURE !== "1" || !raw)(
  "real MySQL candidate join, exact totals/facets/pagination, disabled/stock and revision invalidation",
  async () => {
    const url = new URL(raw!);
    if (
      url.protocol !== "mysql:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/mishop_test" ||
      !url.port ||
      url.port === "3306"
    )
      throw Error("Refuse real DB");
    const redisUrl = new URL(process.env.REDIS_URL ?? "");
    if (redisUrl.hostname !== "127.0.0.1" || !redisUrl.port || redisUrl.port === "6379")
      throw Error("Refuse real Redis");
    const db = await mysql.createConnection(raw!);
    try {
      const orm = drizzle({ client: db, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(orm as unknown as ReturnType<typeof getDatabase>);
      const exact = await searchProducts({ keyword: "小米智能手机" });
      expect(exact.searchDegraded).toBe(false);
      expect(exact.data[0].id).toBe(200);
      for (const keyword of [
        "shouji",
        "shou ji",
        "sj",
        "手機",
        "smartphone",
        "جوال",
        "xiaomii",
        "xiaomi15",
        "夜幕藍",
        "5205",
      ]) {
        const found = await searchProducts({ keyword, size: 100 });
        expect(found.searchDegraded, keyword).toBe(false);
        expect(found.data.length, keyword).toBeGreaterThan(0);
        expect(
          found.data.map((row) => row.id),
          keyword,
        ).not.toContain(203);
      }
      const first = await searchProducts({ keyword: "shouji", categoryId: 200, size: 20, page: 1 });
      const second = await searchProducts({
        keyword: "shouji",
        categoryId: 200,
        size: 20,
        page: 2,
      });
      expect(first.total).toBe(27);
      expect(first.pages).toBe(2);
      expect(first.data).toHaveLength(20);
      expect(second.data).toHaveLength(7);
      expect(new Set([...first.data, ...second.data].map((r) => r.id)).size).toBe(27);
      expect(
        (
          await searchProducts({
            keyword: "shouji",
            categoryId: 200,
            orderBy: ProductOrderBy.PRICE_ASC,
          })
        ).data[0].id,
      ).toBe(201);
      expect(
        (
          await searchProducts({
            keyword: "shouji",
            categoryId: 200,
            orderBy: ProductOrderBy.PRICE_DESC,
          })
        ).data[0].id,
      ).toBe(205);
      expect(
        (
          await searchProducts({
            keyword: "shouji",
            categoryId: 200,
            orderBy: ProductOrderBy.SELLING,
          })
        ).data[0].id,
      ).toBe(201);
      const labels = await searchProducts({
        keyword: "手机",
        categoryId: 201,
        labelId: 2001,
        size: 100,
      });
      expect(labels.total).toBe(2);
      expect(labels.data.map((row) => row.id).sort((a, b) => a - b)).toEqual([200, 205]);
      const stock = await searchProducts({
        keyword: "shouji",
        categoryId: 200,
        onlyAvailable: true,
        size: 100,
      });
      expect(stock.total).toBe(14);
      expect(stock.data.every((row) => row.availability === "available")).toBe(true);
      const [roots, children, facets] = await findSearchFacets(
        { keyword: "shouji", categoryId: 201 },
        200,
      );
      expect(roots.find((row) => row.id === 200)?.count).toBe(27);
      expect(roots.find((row) => row.id === 210)?.count).toBe(1);
      expect(children.find((row) => row.id === 201)?.count).toBe(27);
      expect(facets.find((row) => row.id === 2001)?.count).toBe(2);
      expect(facets.find((row) => row.id === 2002)?.count).toBe(1);
      expect((await searchProducts({ keyword: "zzzxirrelevant" })).total).toBe(0);
      await db.execute("UPDATE products SET name=? WHERE id=204", ["合成空气炸锅"]);
      await invalidateCatalogSearch();
      expect((await searchProducts({ keyword: "空气炸锅" })).data.map((row) => row.id)).toEqual([
        204,
      ]);
      await db.execute("UPDATE products SET enabled=0 WHERE id=200");
      // Even without invalidating text cache, SQL must never return a disabled row.
      expect(
        (await searchProducts({ keyword: "小米智能手机", size: 100 })).data.map((row) => row.id),
      ).not.toContain(200);
      // Simulate interrupted Redis index restore, without deleting any
      // unrelated key. Reader must rebuild one active generation and recover.
      const redis = getRedis();
      const broken = parseGeneration(await redis.get(SEARCH_KEYS.active))!;
      await redis.call("FT.DROPINDEX", generationKeys(broken.gen).index);
      const recovered = await searchProducts({ keyword: "shouji", categoryId: 200, size: 100 });
      expect(recovered.searchDegraded).toBe(false);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).not.toBe(broken.gen);
      await db.execute("UPDATE products SET enabled=1 WHERE id=200");
      await db.execute("UPDATE products SET name='合成电饭煲' WHERE id=204");
      await invalidateCatalogSearch();
      // Existing connection deliberately closed ONLY in this synthetic test
      // process. The actual app server starts a separate fresh connection.
      redis.disconnect();
      const fallback = await searchProducts({ keyword: "小米智能手机" });
      expect(fallback.searchDegraded).toBe(true);
      expect(fallback.data.map((row) => row.id)).toContain(200);
      expect((await searchProducts({ keyword: "shouji" })).searchDegraded).toBe(true);
    } finally {
      await db.execute("UPDATE products SET name='合成电饭煲' WHERE id=204");
      await db.execute("UPDATE products SET enabled=1 WHERE id=200");
      await invalidateCatalogSearch();
      await db.end();
      getRedis().disconnect();
    }
  },
  60000,
);
