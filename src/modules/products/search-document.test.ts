import { expect, it } from "vite-plus/test";
import { makeSearchDocument, addSearchSku, addSearchLabel } from "./search-document";
import { ProductSearchIndex, projectSearchDocument } from "./search-engine";

it("indexes localized operator content without duplicating product identity or stale attribute values", () => {
  const source = {
    id: 17,
    name: "杯子",
    description: "日用器皿",
    slug: "cup-model",
    categoryId: 4,
    translations: {
      "zh-TW": { name: "杯具", description: "耐熱材質" },
      en: { name: "Porcelain chalice", description: "Heatproof ceramic" },
      ar: { name: "كوب خزفي", description: "مقاوم للحرارة" },
      fr: { name: "unrecognizedalias" },
    },
    attributeTranslations: {
      en: { 颜色: { name: "Pigmentation", values: { 红色: "Scarlet", 蓝色: "Obsoletecolor" } } },
      ar: { 颜色: { name: "اللون", values: { 红色: "قرمزي" } } },
    },
  };
  const doc = makeSearchDocument(
    source,
    { id: 4, name: "餐具", parentId: 2, translations: { en: { name: "Dinnerware" } } },
    { id: 2, name: "家居", parentId: 0, translations: { ar: { name: "المنزل" } } },
  );
  addSearchSku(doc, source, {
    id: 42,
    name: "标准版",
    translations: { en: { name: "Signature edition" } },
    attributes: [{ name: "颜色", value: "红色" }],
  });
  addSearchLabel(doc, { name: "限量", translations: { en: { name: "Collectible" } } });
  const index = new ProductSearchIndex([doc]);
  for (const q of [
    "杯子",
    "杯具",
    "Porcelain chalice",
    "كوب خزفي",
    "Heatproof ceramic",
    "مقاوم للحرارة",
    "耐熱材質",
    "Dinnerware",
    "المنزل",
    "Signature edition",
    "Pigmentation",
    "Scarlet",
    "قرمزي",
    "Collectible",
    "42",
  ]) {
    expect(
      index.search(q).map((r) => r.id),
      q,
    ).toEqual([17]);
  }
  expect(index.size).toBe(1);
  expect(index.search("Obsoletecolor")).toEqual([]);
  expect(index.search("unrecognizedalias")).toEqual([]);
  expect(doc.name).toBe("杯子");
  expect(projectSearchDocument(doc).terms.get("porcelainchalice")).toBe(1500);
});
it("repeated translated names and fallback canonical text do not multiply postings", () => {
  const source = { id: 1, name: "杯子", description: null, slug: null, categoryId: 4 };
  const plain = makeSearchDocument(source);
  const translated = makeSearchDocument({
    ...source,
    translations: { "zh-TW": { name: "杯子" }, en: { name: "杯子" } },
  });
  expect(projectSearchDocument(translated)).toEqual(projectSearchDocument(plain));
});
