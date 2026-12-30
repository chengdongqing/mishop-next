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
  expect(shopPrice("zh-CN", 9.9)).toBe("¥9.9");
});

it("uses the narrow CNY symbol with locale numbers and retains existing Chinese grouping policy", () => {
  expect(shopPrice("en", 1234.5)).toBe("¥1,234.5");
  expect(shopPrice("en", -1234.5)).toBe("-¥1,234.5");
  expect(shopPrice("en", "9.99")).toBe("¥9.99");
  expect(shopPrice("zh-CN", 1234.5)).toBe("¥1234.5");
  expect(shopPrice("zh-TW", 9.9)).toBe("¥9.9");
  expect(shopPrice("ar", 1234.5)).toBe(
    new Intl.NumberFormat("ar", {
      style: "currency",
      currency: "CNY",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
      .formatToParts(1234.5)
      .map((part) => (part.type === "currency" ? "¥" : part.value))
      .join(""),
  );
});

it("supports the same narrow currency symbol for the native purchase summary for every locale", () => {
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

it("shows exactly one yuan sign for all locales and preserves signs and Arabic literals", () => {
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    for (const value of [0, -1234.5, 1234.5])
      for (const symbol of [false, true]) {
        const expected = new Intl.NumberFormat(locale, {
          style: "currency",
          currency: "CNY",
          currencyDisplay: "narrowSymbol",
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
          ...(!symbol && locale.startsWith("zh") ? { useGrouping: false } : {}),
        })
          .formatToParts(value)
          .map((p) => (p.type === "currency" ? "¥" : p.value))
          .join("");
        const actual = shopPrice(locale, value, symbol);
        expect(actual).toBe(expected);
        expect(actual.match(/¥/g)).toHaveLength(1);
        expect(actual).not.toMatch(/CN|CNY|￥|元/);
      }
  }
});
