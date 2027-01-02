import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { searchProducts, findSearchFacets } from "./read";
import { ProductOrderBy } from "@/enums/product";
import { getRedis } from "@/infrastructure/redis";
import { SEARCH_KEYS, parseGeneration, generationKeys, tag } from "./redis-search-index";
import { invalidateCatalogSearch } from "./search-revision";
import { rankCatalogSearch } from "./search-catalog";
import { ADMIN_SEARCH } from "./redis-search-keys";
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
      const redis = getRedis();
      const oldPublic = parseGeneration(await redis.get(SEARCH_KEYS.active))!;
      await rankCatalogSearch("合成电饭煲", "admin");
      const oldAdmin = parseGeneration(await redis.get(ADMIN_SEARCH.active))!;
      // Translation-only saves replay into the same active generation, not a
      // fourfold product clone. Unsupported/removed options are not indexed.
      await db.beginTransaction();
      await db.execute("UPDATE products SET translations=?,attribute_translations=? WHERE id=204", [
        JSON.stringify({
          en: { name: "Bespoke chalice", description: "Porcelain craftsmanship" },
          ar: { name: "كوب مصنوع" },
        }),
        JSON.stringify({
          en: {
            颜色: { name: "Pigmentation", values: { 黑色: "Aubergine", 不存在: "Obsoletecolor" } },
          },
        }),
      ]);
      await db.execute("UPDATE product_skus SET translations=? WHERE id=5204", [
        JSON.stringify({ en: { name: "Signature edition" } }),
      ]);
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      for (const keyword of [
        "Bespoke chalice",
        "Porcelain craftsmanship",
        "كوب مصنوع",
        "Pigmentation",
        "Aubergine",
        "Signature edition",
      ]) {
        expect(
          (await rankCatalogSearch(keyword)).map((row) => row.id),
          keyword,
        ).toEqual([204]);
        expect(
          (await rankCatalogSearch(keyword, "admin")).map((row) => row.id),
          keyword,
        ).toEqual([204]);
      }
      expect((await rankCatalogSearch("Obsoletecolor")).map((r) => r.id)).toEqual([]);
      // A removed SKU remains in SQL for order/return history, but neither
      // public nor admin indexing may retain its aliases.
      await db.beginTransaction();
      await db.execute(
        "INSERT INTO product_skus(id,product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(987654,204,'Tombstonevariant',10,'/gone',JSON_ARRAY(),JSON_ARRAY(),999)",
      );
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      expect((await rankCatalogSearch("Tombstonevariant")).map((r) => r.id)).toEqual([204]);
      expect((await rankCatalogSearch("Tombstonevariant", "admin")).map((r) => r.id)).toEqual([
        204,
      ]);
      await db.beginTransaction();
      await db.execute("UPDATE product_skus SET deleted_at=NOW(3) WHERE id=987654");
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      expect((await rankCatalogSearch("Tombstonevariant")).map((r) => r.id)).toEqual([]);
      expect((await rankCatalogSearch("Tombstonevariant", "admin")).map((r) => r.id)).toEqual([]);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      expect(parseGeneration(await redis.get(ADMIN_SEARCH.active))?.gen).toBe(oldAdmin.gen);

      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      expect(parseGeneration(await redis.get(ADMIN_SEARCH.active))?.gen).toBe(oldAdmin.gen);
      await db.beginTransaction();
      const before = { en: { name: "translated old category" } };
      const after = { en: { name: "collectibles corner" } };
      await db.execute("UPDATE product_categories SET translations=? WHERE id=220", [
        JSON.stringify(after),
      ]);
      await db.execute(
        "INSERT INTO content_edit_events(actor_id,resource,resource_id,before_data,after_data) VALUES(1,'category',220,?,?)",
        [
          JSON.stringify({ name: "厨房电器", parentId: 0, translations: before }),
          JSON.stringify({ name: "厨房电器", parentId: 0, translations: after }),
        ],
      );
      await db.commit();
      expect((await rankCatalogSearch("collectibles corner")).map((r) => r.id)).toEqual([204]);
      await db.beginTransaction();
      const labelTranslation = { en: { name: "crownline" } };
      await db.execute("UPDATE product_labels SET translations=? WHERE id=2001", [
        JSON.stringify(labelTranslation),
      ]);
      await db.execute(
        "INSERT INTO content_edit_events(actor_id,resource,resource_id,before_data,after_data) VALUES(1,'label',2001,?,?)",
        [
          JSON.stringify({ name: "旗舰", translations: null }),
          JSON.stringify({ name: "旗舰", translations: labelTranslation }),
        ],
      );
      await db.commit();
      expect((await rankCatalogSearch("crownline")).map((r) => r.id).sort()).toEqual([200, 205]);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      await db.beginTransaction();
      await db.execute(
        "UPDATE products SET translations=NULL,attribute_translations=NULL WHERE id=204",
      );
      await db.execute("UPDATE product_skus SET translations=NULL WHERE id=5204");
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      expect((await rankCatalogSearch("Bespoke chalice")).map((r) => r.id)).toEqual([]);
      expect((await rankCatalogSearch("Bespoke chalice", "admin")).map((r) => r.id)).toEqual([]);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      const oldFields = await redis.hgetall(generationKeys(oldPublic.gen).docs + "204");
      expect(
        Object.entries(oldFields).some(
          ([key, value]) => /^s\d+$/.test(key) && value.split(",").includes(tag("合成电饭煲")),
        ),
      ).toBe(true);
      expect((await rankCatalogSearch("隐藏合成商品", "admin")).map((x) => x.id)).toContain(203);
      // Every real editor commit writes this audit record in the same transaction.
      // Deliberately do not send any Redis invalidation; a Redis outage during
      // a save must not lose it.
      await db.beginTransaction();
      await db.execute("UPDATE products SET name=? WHERE id=204", ["合成空气炸锅"]);
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      expect((await searchProducts({ keyword: "空气炸锅" })).data.map((row) => row.id)).toEqual([
        204,
      ]);
      // The category still contains 电饭煲, so a compound query can legitimately
      // match. Assert the exact old-name posting was actually removed.
      const changedFields = await redis.hgetall(generationKeys(oldPublic.gen).docs + "204");
      expect(
        Object.entries(changedFields).some(
          ([key, value]) => /^s\d+$/.test(key) && value.split(",").includes(tag("合成电饭煲")),
        ),
      ).toBe(false);
      expect((await rankCatalogSearch("空气炸锅", "admin")).map((row) => row.id)).toContain(204);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      expect(parseGeneration(await redis.get(ADMIN_SEARCH.active))?.gen).toBe(oldAdmin.gen);
      // Public disablement removes its document, admin retains the draft.
      await db.beginTransaction();
      await db.execute("UPDATE products SET enabled=0 WHERE id=200");
      await db.execute(
        "INSERT INTO catalog_publication_events(actor_id,product_id,previous_enabled,enabled) VALUES(1,200,1,0)",
      );
      await db.commit();
      expect(
        (await searchProducts({ keyword: "小米智能手机", size: 100 })).data.map((row) => row.id),
      ).not.toContain(200);
      // Simulate interrupted Redis index restore, without deleting any
      // unrelated key. Reader must rebuild one active generation and recover.
      expect((await rankCatalogSearch("小米智能手机", "admin")).map((row) => row.id)).toContain(
        200,
      );
      expect(await redis.exists(generationKeys(oldPublic.gen).docs + "200")).toBe(0);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      // A root category rename affects its child products but not generation ID.
      await db.beginTransaction();
      await db.execute("UPDATE product_categories SET name='唯一码分类' WHERE id=200");
      await db.execute(
        "INSERT INTO content_edit_events(actor_id,resource,resource_id,before_data,after_data) VALUES(1,'category',200,JSON_OBJECT('name','手机数码','parentId',0),JSON_OBJECT('name','唯一码分类','parentId',0))",
      );
      await db.commit();
      expect((await rankCatalogSearch("唯一码分类")).map((row) => row.id)).toContain(201);
      expect((await rankCatalogSearch("唯一码分类")).map((row) => row.id)).not.toContain(204);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      // Commit audit ID N+1 before N (two simultaneous admin transactions).
      // The ordered locking replay must not advance past the older uncommitted
      // row and then permanently lose the change when that row commits.
      const slow = await mysql.createConnection(raw!);
      try {
        await slow.beginTransaction();
        await slow.execute("UPDATE products SET description='uniqueloweventword' WHERE id=204");
        await slow.execute(
          "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
        );
        await db.beginTransaction();
        await db.execute("UPDATE products SET description='uniquehigheventword' WHERE id=202");
        await db.execute(
          "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,202,JSON_OBJECT(),JSON_OBJECT())",
        );
        await db.commit();
        const reading = rankCatalogSearch("uniquehigheventword");
        await new Promise((resolve) => setTimeout(resolve, 50));
        await slow.commit();
        expect((await reading).map((row) => row.id)).toContain(202);
        expect((await rankCatalogSearch("uniqueloweventword")).map((row) => row.id)).toContain(204);
        expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      } finally {
        await slow.end();
      }
      // Backdate metadata to verify elapsed time alone does not trigger a rebuild.
      const stillActive = parseGeneration(await redis.get(SEARCH_KEYS.active))!;
      await redis.set(SEARCH_KEYS.active, JSON.stringify({ ...stillActive, builtAt: 1 }));
      await rankCatalogSearch("唯一码分类");
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(oldPublic.gen);
      // A database restore can leave Redis ahead of the audit journals. Both
      // namespaces must rebuild automatically, even with no newer events.
      const publicBeforeReset = parseGeneration(await redis.get(SEARCH_KEYS.active))!;
      const adminBeforeReset = parseGeneration(await redis.get(ADMIN_SEARCH.active))!;
      await db.execute("UPDATE products SET description='restoredcatalogmarker' WHERE id=204");
      for (const [key, active] of [
        [SEARCH_KEYS.active, publicBeforeReset],
        [ADMIN_SEARCH.active, adminBeforeReset],
      ] as const) {
        await redis.set(
          key,
          JSON.stringify({ ...active, cursors: { ...active.cursors, edits: 1000000 } }),
        );
      }
      expect((await rankCatalogSearch("restoredcatalogmarker")).map((row) => row.id)).toContain(
        204,
      );
      expect(
        (await rankCatalogSearch("restoredcatalogmarker", "admin")).map((row) => row.id),
      ).toContain(204);
      const rebuiltPublic = parseGeneration(await redis.get(SEARCH_KEYS.active))!;
      expect(rebuiltPublic.gen).not.toBe(publicBeforeReset.gen);
      expect(parseGeneration(await redis.get(ADMIN_SEARCH.active))?.gen).not.toBe(
        adminBeforeReset.gen,
      );
      expect(rebuiltPublic.cursors!.edits).toBeLessThan(1000000);
      await db.beginTransaction();
      await db.execute("UPDATE products SET description='afterrestoremarker' WHERE id=204");
      await db.execute(
        "INSERT INTO catalog_edit_events(actor_id,product_id,before_data,after_data) VALUES(1,204,JSON_OBJECT(),JSON_OBJECT())",
      );
      await db.commit();
      expect((await rankCatalogSearch("afterrestoremarker")).map((row) => row.id)).toContain(204);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(rebuiltPublic.gen);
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
      await db.execute("UPDATE product_categories SET name='手机数码' WHERE id=200");
      await db.execute("UPDATE products SET description='厨房电器' WHERE id=204");
      await db.execute("UPDATE products SET description='可连接手机' WHERE id=202");
      await invalidateCatalogSearch().catch(() => {});
      await db.end();
      getRedis().disconnect();
    }
  },
  60000,
);
