import assert from "node:assert/strict";
import { ProductSearchIndex, type SearchDocument } from "@/modules/products/search-engine";
const count = 10_000;
const kinds = [
  "小米智能手机",
  "红米笔记本电脑",
  "蓝牙耳机",
  "智能电视",
  "空气净化器",
  "电饭煲",
  "平板电脑",
  "洗衣机",
];
const docs: SearchDocument[] = Array.from({ length: count }, (_, i) => ({
  id: i + 1,
  name: kinds[i % kinds.length] + " " + (1000 + i) + " Pro",
  slug: "test-" + i,
  skuNames: ["白色 256GB", "黑色 128GB"],
  attributes: ["颜色", "白色", "黑色"],
  categories: [kinds[i % kinds.length]],
  description: "合成家电商品 适合日常使用",
}));
const start = performance.now(),
  index = new ProductSearchIndex(docs),
  buildMs = performance.now() - start;
const samples: string[] = [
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
];
const timings: number[] = [];
for (let i = 0; i < 100; i++) {
  const t = performance.now();
  index.search(samples[i % samples.length]);
  timings.push(performance.now() - t);
}
timings.sort((a, b) => a - b);
assert.equal(index.size, count);
assert.equal(index.search("shouji").length, count / kinds.length);
console.log(
  JSON.stringify({
    syntheticDocuments: count,
    buildMs: Math.round(buildMs),
    p50Ms: +timings[50].toFixed(2),
    p95Ms: +timings[95].toFixed(2),
    heapMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    queryCount: 100,
  }),
);
