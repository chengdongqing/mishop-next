import { it, expect } from "vite-plus/test";
import { defaultSku, selectVariant, variantOptions } from "./variants";
import type { ProductSku } from "@/types/product";
function sku(
  id: number,
  color: string,
  capacity: string,
  edition: string,
  stocks: number,
): ProductSku {
  return {
    id,
    productId: 1,
    name: color + capacity + edition,
    price: String(id * 100),
    pictureUrl: "/" + id + ".jpg",
    gallery: [],
    stocks,
    attributes: [
      { name: "颜色", value: color },
      { name: "容量", value: capacity },
      { name: "版本", value: edition },
    ],
  };
}
const skus = [
  sku(1, "黑", "128", "标准", 2),
  sku(2, "白", "128", "标准", 0),
  sku(3, "白", "256", "升级", 1),
  sku(4, "白", "256", "标准", 2),
];
it("切换颜色时优先有货并尽量保留其他选项，价格图片来自同一 SKU", () => {
  expect(defaultSku(skus)).toBe(skus[0]);
  expect(selectVariant(skus, skus[0], "颜色", "白")).toBe(skus[3]);
  expect(selectVariant(skus, skus[3], "颜色", "黑")).toBe(skus[0]);
});
it("不存在的组合不能选，真实缺货可查看，重复点选不会切走", () => {
  const sizes = variantOptions(skus, skus[0])[1];
  expect(sizes.unavailable).toEqual(["256"]);
  expect(selectVariant(skus, skus[0], "容量", "256")).toBe(skus[0]);
  expect(variantOptions(skus, skus[3])[1].soldOut).toEqual(["128"]);
  expect(selectVariant(skus, skus[3], "容量", "128")).toBe(skus[1]);
  expect(selectVariant(skus, skus[1], "颜色", "白")).toBe(skus[1]);
  expect(defaultSku([skus[1]])).toBe(skus[1]);
});
