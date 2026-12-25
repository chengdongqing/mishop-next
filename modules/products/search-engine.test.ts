import { expect, it } from "vite-plus/test";
import { ProductSearchIndex, normalizeSearch, type SearchDocument } from "./search-engine";
const docs: SearchDocument[] = [
  {
    id: 1,
    name: "小米 15 Ultra 智能手机",
    slug: "xiaomi-15-ultra",
    categories: ["手机"],
    skuIds: [12345],
    skuNames: ["12GB 256GB 黑色"],
    attributes: ["颜色", "黑色"],
    labels: ["旗舰"],
    description: "徕卡影像 5G",
  },
  {
    id: 2,
    name: "红米 Note 13 手機",
    slug: "redmi-note-13",
    categories: ["手机"],
    skuNames: ["白色"],
    description: "日常照片",
  },
  {
    id: 3,
    name: "小米蓝牙耳机",
    slug: "xiaomi-headphones",
    categories: ["耳机"],
    description: "可连接手机",
  },
  {
    id: 4,
    name: "空调 KFR-35",
    slug: "air-conditioner",
    categories: ["空调"],
    description: "家用冷气",
  },
  { id: 5, name: "手工皮革包", slug: "leather-bag", categories: ["皮具"], description: "牛皮材质" },
  { id: 6, name: "小米 15 Pro", slug: "xiaomi-15-pro", categories: ["手机"] },
];
const index = new ProductSearchIndex(docs);
const ids = (q: string) => index.search(q).map((row) => row.id);
it("normalizes simplified, traditional, width, casing and Arabic marks", () => {
  expect(normalizeSearch("  小米　手機 ＰＲＯ　هَاتِف ")).toBe("小米 手机 pro هاتف");
  expect(ids("手機")).toEqual(expect.arrayContaining([1, 2, 6]));
  expect(ids("智能手机")[0]).toBe(1);
});
it("finds full/segmented pinyin, initials and mixed model terms", () => {
  for (const query of [
    "shouji",
    "shou ji",
    "sj",
    "xiao mi 15",
    "xiaomi15",
    "xm15",
    "XIAOMI 15 ULTRA",
  ])
    expect(ids(query), query).toContain(1);
  expect(ids("xiaomierji")[0]).toBe(3);
  expect(ids("KFR35")[0]).toBe(4);
  expect(ids("12345")[0]).toBe(1);
});
it("matches relevant English/Arabic and synonyms, description and attributes", () => {
  for (const query of ["mobile phone", "smartphone", "جَوَّال", "هاتف ذكي", "智慧型手機"])
    expect(ids(query), query).toContain(1);
  expect(ids("黑色")).toContain(1);
  expect(ids("徕卡")).toContain(1);
  expect(ids("旗舰")).toContain(1);
  expect(ids("charger")).toEqual([]);
});
it("exact/name matches outrank aliases, description-only and one-edit typo; avoid noise", () => {
  expect(ids("小米 15 Ultra 智能手机")[0]).toBe(1);
  expect(ids("手机").indexOf(1)).toBeLessThan(ids("手机").indexOf(3));
  expect(ids("xiaomii")).toContain(1);
  expect(ids("xaiomi")).toContain(6);
  expect(ids("xzzzomi")).toEqual([]);
  expect(ids("zxyw irrelevant nonsense")).toEqual([]);
  expect(ids("")).toEqual([]);
});
it("requires matching all words without truncating product candidates", () => {
  expect(ids("小米 耳机")).toEqual([3]);
  expect(ids("手机 黑色")).toEqual([1]);
  expect(ids("手机 皮革")).toEqual([]);
  const many = new ProductSearchIndex(
    Array.from({ length: 250 }, (_, i) => ({
      id: i + 1,
      name: "测试 手机 " + i,
      categories: ["手机"],
    })),
  );
  expect(many.search("shouji")).toHaveLength(250);
});
