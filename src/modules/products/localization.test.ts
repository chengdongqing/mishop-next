import { expect, it } from "vite-plus/test";
import {
  localizedAttributeName,
  localizedAttributeValue,
  pruneAttributeTranslations,
  renameAttributeAxis,
  setAttributeFieldTranslations,
  validateAttributeTranslations,
} from "./localization";
import { validateCatalog } from "./maintenance";
const attrs = [
  { name: "颜色", value: "白色" },
  { name: "颜色", value: "黑色" },
];
it("resolves translated SKU labels without mutating canonical names or values", () => {
  const translations = setAttributeFieldTranslations(
    setAttributeFieldTranslations({}, "颜色", { en: "Color", ar: "اللون" }),
    "颜色",
    { en: "White" },
    "白色",
  );
  expect(localizedAttributeName("颜色", translations, "en")).toBe("Color");
  expect(localizedAttributeValue("颜色", "白色", translations, "en")).toBe("White");
  expect(localizedAttributeValue("颜色", "白色", translations, "ar")).toBe("白色");
  expect(validateAttributeTranslations(translations, attrs).ok).toBe(true);
  expect(validateAttributeTranslations({ en: { 不存在: { name: "Bad" } } }, attrs).ok).toBe(false);
  expect(renameAttributeAxis(translations, "颜色", "色彩").en?.色彩?.values?.白色).toBe("White");
  expect(pruneAttributeTranslations(translations, [{ name: "颜色", value: "黑色" }])).toEqual({
    en: { 颜色: { name: "Color" } },
    ar: { 颜色: { name: "اللون" } },
  });
});
it("accepts manual alternate content and rejects unrecognized locale or unsupported fields", () => {
  const base = {
    name: "商品",
    description: null,
    categoryId: 1,
    variants: [
      {
        name: "白色",
        attributes: [attrs[0]],
        price: "10",
        originalPrice: null,
        stocks: 1,
        limits: null,
      },
    ],
  };
  expect(
    validateCatalog({
      ...base,
      translations: { en: { name: "Product" } },
      attributeTranslations: { en: { 颜色: { name: "Color", values: { 白色: "White" } } } },
    }).ok,
  ).toBe(true);
  expect(validateCatalog({ ...base, translations: { fr: { name: "Product" } } }).ok).toBe(false);
  expect(
    validateCatalog({
      ...base,
      attributeTranslations: { en: { 颜色: { values: { 黑色: "Black" } } } },
    }).ok,
  ).toBe(false);
});
