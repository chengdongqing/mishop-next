import { expect, it } from "vite-plus/test";
import { createShopT, shopMessages, shopPrice } from "./messages";
it("provides all four storefront locales and preserves dynamic content", () => {
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"])
    for (const key of Object.keys(shopMessages) as (keyof typeof shopMessages)[]) {
      expect(createShopT(locale)(key)).not.toBe("");
    }
  expect(createShopT("en")("shop.cartCount", { n: 58 })).toBe("Cart (58)");
  expect(createShopT("en")("shop.addCart")).toBe("Add to cart");
  expect(createShopT("ar")("shop.confirmOrder")).toBe("تأكيد الطلب");
  expect(createShopT("en")("shop.selectVariant", { name: "原始 SKU" })).toBe("Choose 原始 SKU");
  expect(shopPrice("en", 9.9)).not.toContain("元");
  expect(shopPrice("zh-CN", 9.9)).toBe("9.9元");
});

import { localizeDefaultLayoutName } from "./default-layout";
it("localizes exact original seed labels only, never arbitrary merchant names", () => {
  expect(localizeDefaultLayoutName("header", 3, "电视", "en")).toBe("TVs");
  expect(localizeDefaultLayoutName("header", 3, "我自定义的电视", "en")).toBe("我自定义的电视");
  expect(localizeDefaultLayoutName("header", 12, "电视", "en")).toBe("电视");
  expect(localizeDefaultLayoutName("hero", 4, "笔记本 平板 显示器", "en")).toBe(
    "Laptops · Tablets · Monitors",
  );
  expect(localizeDefaultLayoutName("category", 1201, "手机壳", "ar")).toBe("أغطية الهواتف");
  expect(localizeDefaultLayoutName("tab", 1, null, "en")).toBeNull();
});

it("uses the narrow CNY symbol with locale numbers and retains existing Chinese price wording", () => {
  expect(shopPrice("en", 1234.5)).toBe("¥1,234.5");
  expect(shopPrice("en", -1234.5)).toBe("-¥1,234.5");
  expect(shopPrice("en", "9.99")).toBe("¥9.99");
  expect(shopPrice("zh-CN", 1234.5)).toBe("1234.5元");
  expect(shopPrice("zh-TW", 9.9)).toBe("9.9元");
  expect(shopPrice("ar", 1234.5)).toBe(
    new Intl.NumberFormat("ar", {
      style: "currency",
      currency: "CNY",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(1234.5),
  );
});

it("supports the same narrow currency symbol for the native purchase summary without changing existing price wording", () => {
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    const price = shopPrice(locale, 1234.5, true);
    expect(price).toContain("¥");
    expect(price).not.toContain("CN¥");
    expect(createShopT(locale)("shop.effectPreview")).not.toBe("");
    expect(createShopT(locale)("shop.effectPreviewLoading")).not.toBe("");
  }
  expect(createShopT("zh-CN")("shop.effectPreview")).toBe("效果预览");
  expect(createShopT("en")("shop.effectPreview")).toBe("Preview");
  expect(createShopT("ug")("shop.effectPreview")).toBe("效果预览");
});
