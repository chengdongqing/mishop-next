// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { expiredCheckout } from "@/modules/cart/checkout-feedback";
import type { CartProduct } from "@/types/product";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  reload: vi.fn(async () => {}),
  alert: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
}));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ reloadCart: mocks.reload }) }));
vi.mock("@/services/orders", () => ({ createOrder: mocks.create }));
vi.mock("@/components/ui/shop-dialog", () => ({ default: { alert: mocks.alert } }));
vi.mock("@/app/(shop)/(account-center)/user/addresses/form", () => ({ default: vi.fn() }));
import CheckoutBar from "./checkout-bar";
it("expired submission shows exact error, no pay navigation, only confirms return to cart", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const item: CartProduct = {
    id: 1,
    skuId: 2,
    productId: 3,
    productName: "Phone",
    skuName: "Blue",
    fullName: "Phone Blue",
    pictureUrl: "/x",
    price: "50",
    quantity: 1,
    checked: true,
    flashItemId: 7,
    flashUnitPrice: "50",
  };
  try {
    await act(async () =>
      root.render(
        <CheckoutBar
          products={[item]}
          address={{
            id: 1,
            userId: 1,
            recipientName: "A",
            recipientPhone: "13900000000",
            city: [],
            address: "Home",
          }}
        />,
      ),
    );
    const submit = [...host.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "立即下单",
    )!;
    mocks.create.mockResolvedValueOnce({ ok: false, error: expiredCheckout });
    await act(async () => submit.click());
    expect(mocks.alert).toHaveBeenCalledWith(expiredCheckout, expect.any(Function));
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.reload).not.toHaveBeenCalled();
    const onOk = mocks.alert.mock.calls[0][1];
    await act(async () => onOk());
    expect(mocks.reload).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/cart?checkout=changed");
    mocks.create.mockResolvedValueOnce({ ok: false, error: "商品库存不足" });
    await act(async () => submit.click());
    expect(mocks.alert).toHaveBeenLastCalledWith("商品库存不足", undefined);
    expect(mocks.replace).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
