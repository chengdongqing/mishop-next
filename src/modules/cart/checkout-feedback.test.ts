import { it, expect } from "vite-plus/test";
import {
  checkoutPromotionFailure,
  checkoutFailureMessage,
  expiredCheckout,
  changedCheckout,
  needsCartReconfirmation,
} from "./checkout-feedback";
import { createShopT } from "@/i18n/shop/messages";
import { localizeShopError } from "@/i18n/shop/errors";
import type { CartProduct } from "@/types/product";
const product: CartProduct = {
  id: 1,
  skuId: 2,
  productId: 3,
  productName: "Phone",
  skuName: "Blue",
  fullName: "Phone Blue",
  pictureUrl: "/x",
  quantity: 1,
  checked: true,
  price: "100",
  flashItemId: 7,
  flashUnitPrice: "50",
  flashIssue: "闪购活动未开始或已结束",
};
const expected = [{ id: 1, skuId: 2, quantity: 1, price: "50", flashItemId: 7 }];
it("diagnoses only matching selected authoritative cart line and preserves real other failures", () => {
  expect(checkoutPromotionFailure([product], expected)).toBe(expiredCheckout);
  expect(
    checkoutPromotionFailure([{ ...product, flashIssue: "闪购价格已变化，请重新确认" }], expected),
  ).toBe(changedCheckout);
  expect(checkoutPromotionFailure([{ ...product, flashIssue: "超出闪购限购数量" }], expected)).toBe(
    "超出闪购限购数量",
  );
  expect(checkoutPromotionFailure([{ ...product, enabled: false }], expected)).toBeUndefined();
  expect(checkoutPromotionFailure([{ ...product, checked: false }], expected)).toBeUndefined();
  expect(checkoutPromotionFailure([{ ...product, flashItemId: 8 }], expected)).toBeUndefined();
  expect(checkoutPromotionFailure([product], [{ ...expected[0], quantity: 2 }])).toBeUndefined();
  expect(checkoutFailureMessage("商品库存不足")).toBe("商品库存不足");
  expect(checkoutFailureMessage("闪购活动未开始或已结束")).toBe(expiredCheckout);
});
it("requires returning to cart only for new quote, all four locales have meaningful specific message", () => {
  expect(needsCartReconfirmation(expiredCheckout)).toBe(true);
  expect(needsCartReconfirmation(changedCheckout)).toBe(true);
  expect(needsCartReconfirmation("商品库存不足")).toBe(false);
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    const expired = localizeShopError(createShopT(locale), expiredCheckout, locale);
    const changed = localizeShopError(createShopT(locale), changedCheckout, locale);
    expect(expired).not.toBe(changed);
    expect(expired.length).toBeGreaterThan(8);
    if (locale !== "zh-CN") expect(expired).not.toBe(expiredCheckout);
  }
});
