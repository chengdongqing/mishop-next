import { expect, it } from "vite-plus/test";
import { applyCartQuote } from "./cart-quote";
import { cartIssue } from "@/modules/cart/state";
import { matchesCheckout } from "@/modules/cart/rules";
import type { CartProduct } from "@/types/product";
const p: CartProduct = {
  id: 1,
  skuId: 3,
  productId: 2,
  productName: "phone",
  skuName: "blue",
  fullName: "phone blue",
  pictureUrl: "/x",
  price: "100.00",
  quantity: 2,
  checked: true,
  subtotal: "200",
};
const q = {
  id: 9,
  skuId: 3,
  price: "49.00",
  ordinaryPrice: "100.00",
  enabled: 1,
  active: 1,
  eligible: 1,
  remaining: 3,
  userRemaining: 2,
  endsAt: 5000,
  serverNow: 1000,
};
it("quotes an ordinary SKU at current active discounted price, never uses client price", () => {
  expect(applyCartQuote(p, q)).toMatchObject({
    flashItemId: 9,
    flashUnitPrice: "49.00",
    ordinaryPrice: "100.00",
    price: "49.00",
    subtotal: "98",
    flashTiming: { endsAt: 5000, serverNow: 1000 },
  });
  expect(applyCartQuote(p)).toEqual(p);
  expect(applyCartQuote({ ...p, lineKey: "custom" }, q).price).toBe("100.00");
});
it("restores current display price without releasing old quote or authorizing checkout", () => {
  const stored = { ...p, flashItemId: 9, flashUnitPrice: "49.00" };
  expect(applyCartQuote(stored)).toMatchObject({
    price: "100.00",
    flashUnitPrice: "49.00",
    flashItemId: 9,
    flashReprice: { flashItemId: null, price: "100.00" },
    subtotal: "200",
  });
  expect(applyCartQuote(stored, { ...q, id: 10, price: "50.00" })).toMatchObject({
    price: "50.00",
    flashItemId: 9,
    flashUnitPrice: "49.00",
    flashReprice: { flashItemId: 10, price: "50.00" },
  });
  for (const candidate of [
    { ...q, price: "50.00" },
    { ...q, remaining: 1 },
    { ...q, userRemaining: 1 },
    undefined,
  ]) {
    expect(cartIssue(applyCartQuote(stored, candidate))).toBeTruthy();
  }
  expect(cartIssue(applyCartQuote(stored, q))).toBeUndefined();
});
it("requires exact flash item identity even if amount is unchanged", () => {
  const old = { id: 1, skuId: 3, price: "49", quantity: 2, flashItemId: 9 };
  expect(matchesCheckout([old], [{ ...old, flashItemId: 10 }])).toBe(false);
  expect(matchesCheckout([old], [{ ...old, flashItemId: null }])).toBe(false);
  expect(matchesCheckout([old], [{ ...old, price: "49.00" }])).toBe(true);
});
