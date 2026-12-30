import { expect, it } from "vite-plus/test";
import Redis from "ioredis";
import { randomUUID } from "node:crypto";
import { ProductSearchIndex, type SearchDocument } from "./search-engine";
import { searchRedisGeneration } from "./redis-search-query";
import { ADMIN_SEARCH } from "./redis-search-keys";
import {
  SEARCH_KEYS,
  INDEX_FORMAT,
  GEN_PATTERN,
  acquireBuild,
  releaseBuild,
  renewBuild,
  createGeneration,
  writeGenerationBatch,
  replaceGenerationBatch,
  tag,
  verifyGeneration,
  publishGeneration,
  parseGeneration,
  cleanupRetired,
  generationKeys,
} from "./redis-search-index";
const raw = process.env.REDIS_URL;
const fixture = process.env.MISHOP_PRODUCT_SEARCH_FIXTURE === "1";
const doc: SearchDocument[] = [
  {
    id: 1,
    name: "小米 15 Ultra 智能手机",
    slug: "xiaomi-15-ultra",
    categories: ["手机"],
    skuIds: [12345],
    skuNames: ["黑色"],
    description: "徕卡影像",
  },
  { id: 2, name: "红米 Note 13 手機", categories: ["手机"] },
  { id: 3, name: "小米蓝牙耳机", categories: ["耳机"], description: "可连接手机" },
  { id: 4, name: "空调 KFR-35", categories: ["空调"] },
  { id: 5, name: "皮革包", categories: ["皮具"] },
];
it.skipIf(!fixture || !raw)(
  "actual Redis Search query parity, immutable generation CAS/expiry and scoped cleanup",
  async () => {
    const url = new URL(raw!);
    if (url.hostname !== "127.0.0.1" || !url.port || url.port === "6379")
      throw Error("Refuse real Redis");
    const redis = new Redis(raw!, { maxRetriesPerRequest: 1, commandTimeout: 5000 });
    const gens = [randomUUID(), randomUUID(), randomUUID()].map((x) => x.replace(/-/g, ""));
    expect(gens.every((gen) => GEN_PATTERN.test(gen))).toBe(true);
    const sentinel = "fixture:unrelated:session";
    const adminGen = gens[0];
    try {
      await redis.set(sentinel, "keep");
      expect(await acquireBuild(redis, "owner-a")).toBe(true);
      expect(await acquireBuild(redis, "owner-b")).toBe(false);
      await createGeneration(redis, gens[0]);
      await writeGenerationBatch(redis, gens[0], doc);
      await verifyGeneration(redis, gens[0], doc.length);
      const reference = new ProductSearchIndex(doc);
      // The same generation identifier and overlapping IDs are safe across
      // visibility scopes; an unpublished document is never in public search.
      await createGeneration(redis, adminGen, ADMIN_SEARCH);
      await writeGenerationBatch(
        redis,
        adminGen,
        [...doc, { id: 99, name: "内部未上架测试手机" }],
        ADMIN_SEARCH,
      );
      await verifyGeneration(redis, adminGen, doc.length + 1, ADMIN_SEARCH);
      expect(
        (await searchRedisGeneration(redis, adminGen, "内部未上架测试手机", ADMIN_SEARCH)).map(
          (row) => row.id,
        ),
      ).toContain(99);
      expect(
        (await searchRedisGeneration(redis, gens[0], "内部未上架测试手机")).map((row) => row.id),
      ).not.toContain(99);
      expect(await acquireBuild(redis, "admin-owner", ADMIN_SEARCH)).toBe(true);
      await releaseBuild(redis, "admin-owner", ADMIN_SEARCH);
      for (const query of [
        "手機",
        "shouji",
        "shou ji",
        "sj",
        "xiaomi15",
        "xiaomi15ultrazhi",
        "xiaomi15ultrazhinengshou",
        "sho",
        "xm15",
        "xiaomierji",
        "smartphone",
        "هاتف ذكي",
        "xiaomii",
        "xaiomi",
        "12345",
        "KFR35",
        "小米 耳机",
        "zzzirrelevant",
        "%{}!",
      ]) {
        const actual = (await searchRedisGeneration(redis, gens[0], query)).map((row) => row.id);
        const expected = reference.search(query).map((row) => row.id);
        expect(
          actual.sort((a, b) => a - b),
          query,
        ).toEqual(expected.sort((a, b) => a - b));
      }
      expect((await searchRedisGeneration(redis, gens[0], "小米 15 Ultra 智能手机"))[0].id).toBe(1);
      // Replacing a document removes every old score field, and removing the
      // last occurrence deletes vocabulary/masks rather than leaking terms.
      const replacement = { id: 4, name: "独特 replacementverylongword" };
      const keys = generationKeys(gens[0]);
      expect(await replaceGenerationBatch(redis, gens[0], [{ id: 4, doc: replacement }])).toBe(0);
      expect((await searchRedisGeneration(redis, gens[0], "KFR35")).map((r) => r.id)).not.toContain(
        4,
      );
      expect(
        (await searchRedisGeneration(redis, gens[0], "replacementverylongword")).map((r) => r.id),
      ).toContain(4);
      expect(await redis.zscore(keys.lex, "replacementverylongword")).not.toBeNull();
      expect(await redis.exists(keys.fuzzy + tag("replacementverylongword"))).toBe(1);
      expect(await replaceGenerationBatch(redis, gens[0], [{ id: 4, doc: null }])).toBe(-1);
      expect(await redis.zscore(keys.lex, "replacementverylongword")).toBeNull();
      expect(await redis.exists(keys.fuzzy + tag("replacementverylongword"))).toBe(0);
      expect(await redis.hget(keys.masks, tag("replacementverylongword"))).toBeNull();
      expect(await replaceGenerationBatch(redis, gens[0], [{ id: 4, doc: doc[3] }])).toBe(1);
      await verifyGeneration(redis, gens[0], doc.length);

      await redis.set(SEARCH_KEYS.revision, "1");
      expect(
        await publishGeneration(redis, "owner-a", {
          gen: gens[0],
          format: INDEX_FORMAT,
          revision: "0",
          builtAt: Date.now(),
          count: doc.length,
        }),
      ).toBe(false);
      expect(await redis.get(SEARCH_KEYS.active)).toBeNull();
      await redis.pexpire(SEARCH_KEYS.lock, 1);
      await new Promise((r) => setTimeout(r, 10));
      expect(await acquireBuild(redis, "owner-b")).toBe(true);
      await releaseBuild(redis, "owner-a");
      expect(await redis.get(SEARCH_KEYS.lock)).toBe("owner-b");
      expect(await renewBuild(redis, "owner-a", gens[0])).toBe(false);
      expect(await renewBuild(redis, "owner-b", gens[0])).toBe(true);
      expect(
        await publishGeneration(redis, "owner-b", {
          gen: gens[0],
          format: INDEX_FORMAT,
          revision: "1",
          builtAt: Date.now(),
          count: doc.length,
        }),
      ).toBe(true);
      await createGeneration(redis, gens[1]);
      await writeGenerationBatch(redis, gens[1], doc.slice(0, 2));
      await verifyGeneration(redis, gens[1], 2);
      expect(
        await publishGeneration(redis, "owner-b", {
          gen: gens[1],
          format: INDEX_FORMAT,
          revision: "1",
          builtAt: Date.now(),
          count: 2,
        }),
      ).toBe(true);
      expect(parseGeneration(await redis.get(SEARCH_KEYS.active))?.gen).toBe(gens[1]);
      // Old generation is still valid during read grace, then only scoped keys are reclaimed.
      expect((await searchRedisGeneration(redis, gens[0], "shouji")).length).toBeGreaterThan(0);
      await redis.zadd(SEARCH_KEYS.gc, Date.now() - 1, gens[0]);
      await cleanupRetired(redis);
      await expect(redis.call("FT.INFO", generationKeys(gens[0]).index)).rejects.toThrow();
      expect(await redis.get(sentinel)).toBe("keep");
      expect(await redis.call("FT.INFO", generationKeys(gens[1]).index)).toBeTruthy();
    } finally {
      // Exact owned fixture keys only; no FLUSHDB or other data deletion.
      await redis.del(SEARCH_KEYS.active, SEARCH_KEYS.lock, SEARCH_KEYS.revision);
      for (const gen of gens) await redis.zadd(SEARCH_KEYS.gc, 0, gen);
      for (let i = 0; i < 3; i++) await cleanupRetired(redis);
      await redis.del(ADMIN_SEARCH.active, ADMIN_SEARCH.lock);
      await redis.zadd(ADMIN_SEARCH.gc, 0, adminGen);
      for (let i = 0; i < 3; i++) await cleanupRetired(redis, ADMIN_SEARCH);
      await redis.del(sentinel);
      redis.disconnect();
    }
  },
  60000,
);
