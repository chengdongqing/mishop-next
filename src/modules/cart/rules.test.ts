import { it, expect } from "vite-plus/test";
import { cartInput, cartPatch, quantityError, matchesCheckout, checkoutInput } from "./rules";

const sku = { stocks: 5, limits: 3 };
it.each([0, -1, 1.5, NaN, Infinity, 2147483648])("拒绝非法数量 %s", (quantity) => {
  expect(cartInput.safeParse({ skuId: 1, quantity }).success).toBe(false);
  expect(cartPatch.safeParse({ id: 1, quantity }).success).toBe(false);
  expect(quantityError(quantity, sku)).toBeTruthy();
});
it("区分限购、库存不足和恰好达到上限", () => {
  expect(quantityError(3, sku)).toBeUndefined();
  expect(quantityError(4, sku)).toContain("限购");
  expect(quantityError(6, { ...sku, limits: null })).toContain("库存");
  expect(quantityError(1, { stocks: 0, limits: null })).toContain("库存");
});
it("允许单独取消勾选，不允许空更新", () => {
  expect(cartPatch.parse({ id: 1, checked: false })).toEqual({ id: 1, checked: false });
  expect(cartPatch.safeParse({ id: 1 }).success).toBe(false);
});
const line = { id: 1, skuId: 2, quantity: 1, price: "1.00" };
const second = { ...line, id: 2, skuId: 3 };
it("结算忽略行顺序，拒绝重复或缺失的行", () => {
  expect(matchesCheckout([line, second], [second, line])).toBe(true);
  expect(matchesCheckout([line, second], [line, line])).toBe(false);
  expect(matchesCheckout([line], [line, second])).toBe(false);
  expect(checkoutInput.safeParse([]).success).toBe(false);
});
it.each([{ price: "2.00" }, { quantity: 2 }, { skuId: 3 }, { id: 3 }])(
  "拒绝变化的结算信息 %o",
  (change) => {
    expect(matchesCheckout([line], [{ ...line, ...change }])).toBe(false);
  },
);

it("结算价格按金额比较，保留分的差异", () => {
  for (const price of ["1", "1.0", "1.00"]) {
    expect(matchesCheckout([line], [{ ...line, price }])).toBe(true);
  }
  expect(matchesCheckout([line], [{ ...line, price: "1.01" }])).toBe(false);
});
it.each(["", "-1", "1e0", "Infinity", "1.001", "100000000"])("拒绝非法快照金额 %s", (price) => {
  expect(checkoutInput.safeParse([{ ...line, price }]).success).toBe(false);
});

it("旧结算确认不能提交变化后的规格版本，即使价格和SKU未变", () => {
  expect(
    matchesCheckout([{ ...line, attributeRevision: 2 }], [{ ...line, attributeRevision: 1 }]),
  ).toBe(false);
  expect(matchesCheckout([{ ...line, attributeRevision: 2 }], [line])).toBe(false);
  expect(
    matchesCheckout([{ ...line, attributeRevision: 2 }], [{ ...line, attributeRevision: 2 }]),
  ).toBe(true);
  expect(matchesCheckout([{ ...line, attributeRevision: 1 }], [line])).toBe(true);
});
