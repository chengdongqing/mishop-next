import { expect, it } from "vite-plus/test";
import { syncVariantNames, variantShortName } from "./variant-name";
import type { ProductAttributeTranslations, ProductNameTranslations } from "@/types/product";
type Row = {
  key: string;
  name: string;
  values: string[];
  translations?: ProductNameTranslations;
  price: string;
  stocks: string;
  pictureUrl: string;
  id: number;
};
const axes = ["版本", "颜色"];
const black: Row = {
  key: "black",
  id: 53,
  name: "手工旗舰简称",
  values: ["12GB+512GB", "黑色"],
  price: "7999",
  stocks: "10",
  pictureUrl: "/black.png",
  translations: { en: { name: "12GB+512GB Black" }, ar: { name: "اسم مخصص" } },
};
const white: Row = {
  ...black,
  key: "white",
  id: 54,
  name: "白色专用",
  values: ["12GB+512GB", "白色"],
  translations: { en: { name: "Custom white" } },
};
const labels: ProductAttributeTranslations = {
  en: { 颜色: { values: { 黑色: "Black", 白色: "White", 蓝色: "Blue" } } },
  ar: { 颜色: { values: { 黑色: "أسود", 蓝色: "أزرق" } } },
};
const before = { axes, rows: [black, white], attributeTranslations: labels };
it("syncs only the changed combination, preserving price, stock, identity, image and manually authored other language", () => {
  const edited = { ...before, rows: [{ ...black, values: ["12GB+512GB", "蓝色"] }, white] };
  const result = syncVariantNames(before, edited);
  expect(result[0]).toMatchObject({
    name: "12GB+512GB 蓝色",
    price: "7999",
    stocks: "10",
    pictureUrl: "/black.png",
    id: 53,
    translations: { en: { name: "12GB+512GB Blue" }, ar: { name: "اسم مخصص" } },
  });
  expect(result[1]).toBe(white);
  expect(black.name).toBe("手工旗舰简称");
});
it("axis rename, deletion or reorder follows the new ordered values; non-attribute edits retain manual shorthand", () => {
  const renamed = { ...before, axes: ["容量", "颜色"] };
  expect(syncVariantNames(before, renamed)[0].name).toBe("12GB+512GB 黑色");
  const reordered = {
    ...before,
    axes: ["颜色", "版本"],
    rows: [
      { ...black, values: ["黑色", "12GB+512GB"] },
      { ...white, values: ["白色", "12GB+512GB"] },
    ],
  };
  expect(syncVariantNames(before, reordered).map((r) => r.name)).toEqual([
    "黑色 12GB+512GB",
    "白色 12GB+512GB",
  ]);
  const removed = {
    ...before,
    axes: ["颜色"],
    rows: [
      { ...black, values: ["黑色"] },
      { ...white, values: ["白色"] },
    ],
  };
  expect(syncVariantNames(before, removed).map((r) => r.name)).toEqual(["黑色", "白色"]);
  expect(
    syncVariantNames(before, {
      ...before,
      rows: [{ ...black, price: "5", name: "New manual" }, white],
    })[0].name,
  ).toBe("New manual");
});
it("partial blank attributes do not overwrite a name; long precise combinations are not silently truncated", () => {
  const added = {
    ...before,
    axes: [...axes, ""],
    rows: [{ ...black, values: [...black.values, ""] }, white],
  };
  expect(syncVariantNames(before, added)[0].name).toBe(black.name);
  const complete = { ...before, rows: [{ ...black, values: ["new", "黑色"] }, white] };
  expect(syncVariantNames(before, complete)[0].name).toBe("new 黑色");
  expect(variantShortName(["a".repeat(32), "b"])).toBe("a".repeat(32) + " b");
});
it("translation edits only synchronize matching generated language names, not canonical or custom labels", () => {
  const next = {
    ...before,
    attributeTranslations: {
      ...labels,
      en: { 颜色: { values: { 黑色: "Deep Black", 白色: "Off White", 蓝色: "Blue" } } },
    },
  };
  const result = syncVariantNames(before, next);
  expect(result[0].name).toBe(black.name);
  expect(result[0].translations?.en?.name).toBe("12GB+512GB Deep Black");
  expect(result[0].translations?.ar?.name).toBe("اسم مخصص");
  expect(result[1]).toBe(white);
});
