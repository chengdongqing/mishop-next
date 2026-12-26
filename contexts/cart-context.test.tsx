// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { CartProvider, useCart } from "./cart-context";
import type { CartProduct } from "@/types/product";
import { cartKey } from "@/modules/cart/storage";

const fixtures = vi.hoisted(() => ({
  user: null as { id: number } | null,
  status: "pending" as "pending" | "authenticated" | "guest",
  findCartItems: vi.fn(),
  syncCart: vi.fn(),
  warning: vi.fn(),
}));
vi.mock("./user-info-context", () => ({
  useUserInfo: () => fixtures.user,
  useUserInfoStatus: () => fixtures.status,
}));
vi.mock("@/services/cart", () => ({
  findCartItems: fixtures.findCartItems,
  syncCart: fixtures.syncCart,
}));
vi.mock("@/components/ui/toast", () => ({ default: { warning: fixtures.warning } }));

const line = (id: number): CartProduct => ({
  id,
  productId: 2,
  skuId: id,
  productName: "手机",
  fullName: "手机 黑",
  skuName: "黑",
  quantity: 1,
  checked: true,
  price: "10.10",
  pictureUrl: "/a.png",
});
it("keeps homepage mounted, hides cart during resolution, reuses only identical identity", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let mounts = 0,
    unmounts = 0;
  let cart: ReturnType<typeof useCart>;
  fixtures.findCartItems.mockImplementation(async () => [line(fixtures.user!.id)]);
  function Child() {
    cart = useCart();
    useEffect(() => {
      mounts++;
      return () => {
        unmounts++;
      };
    }, []);
    return (
      <output>{cart.isLoading ? "pending" : cart.products.map((p) => p.skuId).join(",")}</output>
    );
  }
  async function render(status: typeof fixtures.status, id?: number) {
    fixtures.status = status;
    fixtures.user = id === undefined ? null : { id };
    await act(async () =>
      root.render(
        <CartProvider>
          <Child />
        </CartProvider>,
      ),
    );
  }
  try {
    await render("pending");
    expect(host.textContent).toBe("pending");
    await render("authenticated", 21);
    expect(host.textContent).toBe("21");
    await render("pending");
    expect(host.textContent).toBe("pending");
    expect(cart!.products).toEqual([]);
    await expect(cart!.reloadCart()).rejects.toThrow("身份");
    await render("authenticated", 21);
    expect(host.textContent).toBe("21");
    expect(fixtures.findCartItems).toHaveBeenCalledTimes(1);
    await render("pending");
    await render("authenticated", 22);
    expect(host.textContent).toBe("22");
    expect(fixtures.findCartItems).toHaveBeenCalledTimes(2);
    await render("pending");
    localStorage.setItem(cartKey, JSON.stringify([line(7)]));
    await render("guest");
    expect(host.textContent).toBe("7");
    expect(fixtures.findCartItems).toHaveBeenCalledTimes(2);
    expect(mounts).toBe(1);
    expect(unmounts).toBe(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});

it("a late previous-account cart response cannot overwrite the new account", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const a = Promise.withResolvers<CartProduct[]>();
  fixtures.findCartItems
    .mockReset()
    .mockImplementationOnce(() => a.promise)
    .mockResolvedValueOnce([line(22)]);
  function Child() {
    const cart = useCart();
    return <output>{cart.products.map((p) => p.skuId).join(",")}</output>;
  }
  async function render(status: typeof fixtures.status, id?: number) {
    fixtures.status = status;
    fixtures.user = id === undefined ? null : { id };
    await act(async () =>
      root.render(
        <CartProvider>
          <Child />
        </CartProvider>,
      ),
    );
  }
  try {
    await render("authenticated", 21);
    expect(host.textContent).toBe("");
    await render("pending");
    await render("authenticated", 22);
    expect(host.textContent).toBe("22");
    await act(async () => a.resolve([line(21)]));
    expect(host.textContent).toBe("22");
    expect(fixtures.findCartItems).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});
