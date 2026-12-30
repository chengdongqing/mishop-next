// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { CartProduct, RecommendedProduct } from "@/types/product";
const f = vi.hoisted(() => ({
  cart: [] as CartProduct[],
  loading: true,
  user: null as { id: number } | null,
  status: "pending",
  find: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/contexts/cart-context", () => ({
  useCart: () => ({ products: f.cart, isLoading: f.loading, addToCart: vi.fn() }),
}));
vi.mock("@/contexts/user-info-context", () => ({
  useUserInfo: () => f.user,
  useUserInfoStatus: () => f.status,
}));
vi.mock("@/services/products", () => ({ findRecommendedProducts: f.find }));
vi.mock("@/components/ui/shop-dialog", () => ({ default: { alert: vi.fn() } }));
import RecommendProducts from "./recommend-products";
const product = (id: number): RecommendedProduct => ({
  productId: id,
  skuId: id,
  productName: "Product " + id,
  skuName: "Variant",
  fullName: "Product " + id,
  pictureUrl: "/x",
  price: "9.00",
  reviews: 1,
});
it("waits for resolved cart; canonicalizes quote context; ignores stale responses and hides empty results", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const first = Promise.withResolvers<RecommendedProduct[]>(),
    second = Promise.withResolvers<RecommendedProduct[]>();
  f.find
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValueOnce([]);
  const render = async () =>
    act(async () => root.render(<RecommendProducts type="grid" categoryId={5} />));
  try {
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(f.find).not.toHaveBeenCalled();
    f.loading = false;
    f.status = "authenticated";
    f.user = { id: 3 };
    f.cart = [
      { ...product(8), quantity: 1, checked: true },
      { ...product(4), quantity: 1, checked: true },
      { ...product(8), skuId: 9, quantity: 1, checked: true },
    ];
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(f.find).toHaveBeenCalledWith(
      10,
      {
        productIds: [4, 8],
        excludeProductIds: [4, 8],
        categoryId: 5,
        cartStyle: true,
      },
      "zh-CN",
    );
    f.cart = f.cart.map((p) => ({ ...p, quantity: 2 })).reverse();
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(f.find).toHaveBeenCalledTimes(1);
    f.cart.push({ ...product(7), quantity: 1, checked: true });
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(f.find).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve([product(21)]));
    expect(host.textContent).toContain("Product 21");
    await act(async () => first.resolve([product(99)]));
    expect(host.textContent).not.toContain("Product 99");
    f.user = { id: 5 };
    await render();
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(f.find).toHaveBeenCalledTimes(3);
    expect(host.querySelector("section")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
