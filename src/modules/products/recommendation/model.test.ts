import { expect, it } from "vite-plus/test";
import {
  buildSignals,
  normalizeContext,
  rankRecommendations,
  recommendationLimit,
  type Candidate,
} from "./model";
const p = (
  id: number,
  categoryId: number,
  sales = 0,
  labels: number[] = [],
  stocks = 3,
): Candidate => ({
  id,
  productId: id,
  productName: "Product" + id,
  fullName: "Product " + id,
  skuId: id * 100,
  skuName: "A",
  price: "10.00",
  pictureUrl: "/a.png",
  categoryId,
  rootId: categoryId === 2 ? 1 : categoryId,
  labels,
  sales,
  ageDays: 40,
  stocks,
  reviews: 0,
});
it("minimum three distinct buyers; pair normalization and contextual signal beat unrelated popularity", () => {
  const signal = buildSignals([
    { kind: "popular", anchor: 1, candidate: null, buyers: 5 },
    { kind: "popular", anchor: 2, candidate: null, buyers: 4 },
    { kind: "pair", anchor: 1, candidate: 2, buyers: 3 },
    { kind: "pair", anchor: 1, candidate: 3, buyers: 2 },
  ]);
  expect(signal.pairs.get(1)?.has(3)).toBe(false);
  const seed = p(1, 1, 2, [7]);
  const result = rankRecommendations(
    [seed, p(2, 7), p(3, 8, 999), p(4, 2, 0, [7]), p(5, 1, 0, [7])],
    [seed],
    undefined,
    signal,
    [],
    4,
  );
  expect(result[0].id).toBe(2);
  expect(result.map((r) => r.id)).not.toContain(1);
  expect(result.findIndex((x) => x.id === 5)).toBeLessThan(result.findIndex((x) => x.id === 3));
});
it("cold start is deterministic, diversified and excludes duplicates/unavailable/cart products", () => {
  const rows = [
    p(1, 1, 100),
    p(2, 1, 90),
    p(3, 1, 80),
    p(4, 2, 1),
    p(5, 3, 1),
    p(6, 4, 200, [], 0),
    p(7, 2, 300),
    p(4, 2, 1),
  ];
  const first = rankRecommendations(rows, [], undefined, undefined, [7], 4).map((r) => r.id);
  expect(first).toEqual(
    rankRecommendations([...rows].reverse(), [], undefined, undefined, [7], 4).map((r) => r.id),
  );
  expect(first).not.toContain(3);
  expect(first).not.toContain(6);
  expect(first).not.toContain(7);
  expect(new Set(first).size).toBe(4);
});
it("clamps untrusted input and never treats strings, negative IDs or oversized limits as valid keys", () => {
  expect(
    normalizeContext({
      productIds: [3, 3, 1, -1, "2", NaN, 5, 7, 99],
      categoryId: "1",
      excludeProductIds: [10, 2],
      cartStyle: true,
    }),
  ).toEqual({ ids: [1, 3, 5, 7], exclude: [2, 10], categoryId: undefined, cartStyle: true });
  expect(recommendationLimit(500)).toBe(20);
  expect(recommendationLimit(-9)).toBe(0);
});
