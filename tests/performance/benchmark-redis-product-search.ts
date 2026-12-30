import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import {
  createGeneration,
  writeGenerationBatch,
  verifyGeneration,
  cleanupRetired,
  SEARCH_KEYS,
} from "@/modules/products/redis-search-index";
import { searchRedisGeneration } from "@/modules/products/redis-search-query";
import type { SearchDocument } from "@/modules/products/search-engine";
const raw = process.env.REDIS_URL;
if (process.env.MISHOP_PRODUCT_SEARCH_FIXTURE !== "1" || !raw)
  throw Error("Isolated Redis benchmark only");
const url = new URL(raw);
if (url.hostname !== "127.0.0.1" || !url.port || url.port === "6379")
  throw Error("Refuse real Redis");
const redis = new Redis(raw, { maxRetriesPerRequest: 1, commandTimeout: 5000 });
const gen = randomUUID().replace(/-/g, ""),
  count = 10000;
const categories = [
  "小米智能手机",
  "红米笔记本电脑",
  "蓝牙耳机",
  "智能电视",
  "空气净化器",
  "电饭煲",
  "平板电脑",
  "洗衣机",
];
function doc(i: number): SearchDocument {
  return {
    id: i + 1,
    name: "合成商品 " + categories[i % categories.length] + " " + (1000 + i) + " Pro",
    slug: "synthetic-" + i,
    skuNames: ["白色 256GB", "黑色 128GB"],
    attributes: ["颜色", "白色", "黑色"],
    categories: [categories[i % categories.length]],
    description: "合成家电商品 适合日常使用",
  };
}
async function usedMemory() {
  return Number((await redis.info("memory")).match(/^used_memory:(\d+)/m)?.[1] ?? 0);
}
const before = await usedMemory(),
  heapBefore = process.memoryUsage().heapUsed,
  start = performance.now();
let peakHeap = heapBefore;
try {
  await createGeneration(redis, gen);
  for (let i = 0; i < count; i += 100) {
    await writeGenerationBatch(
      redis,
      gen,
      Array.from({ length: Math.min(100, count - i) }, (_, j) => doc(i + j)),
    );
    peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
  }
  await verifyGeneration(redis, gen, count);
  const buildMs = performance.now() - start,
    after = await usedMemory();
  const timings: number[] = [];
  const queries = [
    "shouji",
    "shou ji",
    "sj",
    "小米",
    "手機",
    "xiaomii",
    "耳机",
    "smartphone",
    "هاتف",
    "1234",
    "nothingxyz",
    "合成商品",
  ];
  for (let i = 0; i < 48; i++) {
    const start = performance.now();
    await searchRedisGeneration(redis, gen, queries[i % queries.length]);
    timings.push(performance.now() - start);
    peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
  }
  timings.sort((a, b) => a - b);
  assert.equal(
    (await searchRedisGeneration(redis, gen, "shouji")).length,
    count / categories.length,
  );
  const broadStart = performance.now();
  assert.equal((await searchRedisGeneration(redis, gen, "合成商品")).length, count);
  const broadMs = performance.now() - broadStart;
  console.log(
    JSON.stringify({
      syntheticDocuments: count,
      buildMs: Math.round(buildMs),
      p50Ms: +timings[24].toFixed(2),
      p95Ms: +timings[45].toFixed(2),
      redisDeltaMB: Math.round((after - before) / 1048576),
      nodePeakHeapMB: Math.round(peakHeap / 1048576),
      nodeInitialHeapMB: Math.round(heapBefore / 1048576),
      allMatches: count,
      broadMs: +broadMs.toFixed(2),
      estimatedTwoGenerationsMB: Math.round((before + 2 * (after - before)) / 1048576),
      queryCount: timings.length,
    }),
  );
} finally {
  await redis.zadd(SEARCH_KEYS.gc, 0, gen);
  await cleanupRetired(redis);
  redis.disconnect();
}
