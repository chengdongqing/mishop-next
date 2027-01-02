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
it("不存在的组合不展示，真实缺货可查看，重复点选不会切走", () => {
  const sizes = variantOptions(skus, skus[0])[1];
  expect(sizes.values).toEqual(["128"]);
  expect(sizes.unavailable).toEqual(["256"]);
  expect(selectVariant(skus, skus[0], "容量", "256")).toBe(skus[0]);
  expect(variantOptions(skus, skus[3])[1].soldOut).toEqual(["128"]);
  expect(selectVariant(skus, skus[3], "容量", "128")).toBe(skus[1]);
  expect(selectVariant(skus, skus[1], "颜色", "白")).toBe(skus[1]);
  expect(defaultSku([skus[1]])).toBe(skus[1]);
});
it("Xiaomi 18 Pro Max: 普通版本藏掉透明版，特别版仍展示真实缺货的透明版", () => {
  const make = (id: number, edition: string, color: string, stocks: number): ProductSku => ({
    id,
    productId: 104,
    name: edition + " " + color,
    price: id === 69 ? "10999.00" : "7999.00",
    pictureUrl: "/" + color + ".png",
    gallery: [],
    stocks,
    attributes: [
      { name: "版本", value: edition },
      { name: "颜色", value: color },
    ],
  });
  const black = make(53, "12GB+512GB", "黑色", 10);
  const white = make(54, "12GB+512GB", "白色", 0);
  const transparent = make(69, "16GB+1TB 特别版", "透明版", 0);
  const catalog = [black, white, transparent];
  const colors = variantOptions(catalog, black)[1];
  expect(colors.values).toEqual(["黑色", "白色"]);
  expect(colors.unavailable).toContain("透明版");
  expect(colors.soldOut).toEqual(["白色"]);
  expect(selectVariant(catalog, black, "颜色", "透明版")).toBe(black);
  expect(variantOptions(catalog, black)[0].values).toContain("16GB+1TB 特别版");
  expect(selectVariant(catalog, black, "版本", "16GB+1TB 特别版")).toBe(transparent);
  expect(variantOptions(catalog, transparent)[1].values).toEqual(["透明版"]);
  expect(variantOptions(catalog, transparent)[1].soldOut).toEqual(["透明版"]);
  const stockedTransparent = { ...transparent, stocks: 1 };
  expect(variantOptions([black, white, stockedTransparent], stockedTransparent)[1].soldOut).toEqual(
    [],
  );
  expect(selectVariant(catalog, transparent, "版本", "12GB+512GB")).toBe(black);
});

it("空目录没有默认项或规格", () => {
  expect(defaultSku([])).toBeUndefined();
  expect(variantOptions([])).toEqual([]);
});

it("相同库存状态和匹配数时按精确价格再按 ID，输入顺序不影响结果", () => {
  const base = sku(9, "黑", "128", "标准", 1);
  const expensive = { ...sku(1, "白", "256", "标准", 2), price: "1.000000000000000002" };
  const cheap = { ...sku(2, "白", "128", "升级", 1), price: "1.000000000000000001" };
  const tie = { ...sku(3, "白", "128", "特别", 4), price: cheap.price };
  for (const rows of [
    [base, expensive, tie, cheap],
    [cheap, tie, expensive, base],
  ]) {
    expect(defaultSku(rows)).toBe(cheap);
    expect(selectVariant(rows, base, "颜色", "白")).toBe(cheap);
  }
});
