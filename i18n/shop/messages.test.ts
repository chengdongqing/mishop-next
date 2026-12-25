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
