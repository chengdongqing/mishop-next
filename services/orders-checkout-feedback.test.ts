import { expect, it, vi } from "vite-plus/test";
import { expiredCheckout, changedCheckout } from "@/modules/cart/checkout-feedback";
import { CartError } from "@/modules/cart/rules";
const f = vi.hoisted(() => ({
  checkout: vi.fn(),
  cart: vi.fn(),
  place: vi.fn(),
  user: vi.fn(async () => 1),
  admit: vi.fn(async () => true),
  schedule: vi.fn(),
  approve: vi.fn(async () => new Map()),
}));
vi.mock("@/modules/auth/session", () => ({ requireUserId: f.user }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({}) }));
vi.mock("@/infrastructure/redis", () => ({ getRedis: () => ({}) }));
vi.mock("@/infrastructure/config", () => ({ paymentTimeoutMinutes: () => 30 }));
vi.mock("@/modules/orders/read", () => ({ readOrder: vi.fn(), readOrders: vi.fn() }));
vi.mock("@/jobs/queues/schedule", () => ({ scheduleCancellation: f.schedule }));
vi.mock("@/modules/flash-sale/admission", () => ({ admitFlash: f.admit }));
vi.mock("@/modules/orders/create", () => ({ placeOrder: f.place }));
vi.mock("@/modules/cart/read", () => ({ readCheckout: f.checkout, readCart: f.cart }));
vi.mock("@/modules/cart/checkout-policy", () => ({ approveCartCustomization: f.approve }));
vi.mock("@/modules/payments/service", () => ({ cancelOrderSafely: vi.fn() }));
vi.mock("@/modules/orders/receive", () => ({ confirmReceipt: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
import { createOrder } from "./orders";
const expected = [{ id: 1, skuId: 2, quantity: 1, price: "50", flashItemId: 7 }];
it("server action reads owned cart only after invalid flash checkout, returns explicit reason and never invokes order transaction", async () => {
  f.checkout.mockResolvedValueOnce(null);
  f.cart.mockResolvedValueOnce([
    {
      id: 1,
      skuId: 2,
      quantity: 1,
      price: "100",
      checked: true,
      enabled: true,
      flashItemId: 7,
      flashIssue: "闪购活动未开始或已结束",
    },
  ]);
  expect(await createOrder(1, expected)).toEqual({ ok: false, error: expiredCheckout });
  expect(f.place).not.toHaveBeenCalled();
  expect(f.schedule).not.toHaveBeenCalled();
  expect(f.cart).toHaveBeenCalledWith(expect.anything(), 1);
  f.checkout.mockResolvedValueOnce(null);
  expect(await createOrder(1, [{ ...expected[0], flashItemId: null }])).toEqual({
    ok: false,
    error: "购物车已变化，请重新结算",
  });
  expect(f.cart).toHaveBeenCalledTimes(1);
});
it("quote expiration or changed price between initial read and transaction is also explicit", async () => {
  f.checkout.mockResolvedValueOnce({ products: [{ flashItemId: 7 }] });
  f.place.mockRejectedValueOnce(new CartError("闪购价格已变化，请重新确认"));
  expect(await createOrder(1, expected)).toEqual({ ok: false, error: changedCheckout });
  expect(f.schedule).not.toHaveBeenCalled();
});
