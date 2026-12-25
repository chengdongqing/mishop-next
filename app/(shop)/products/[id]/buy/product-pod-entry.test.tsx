// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vite-plus/test";
import { ProductProvider } from "@/contexts/product-context";
import type { DetailProduct, ProductSku } from "@/types/product";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
import ProductContent from "./product-content";

const mocks = vi.hoisted(() => ({ addToCart: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => "/products/1/buy",
}));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ addToCart: mocks.addToCart }) }));
vi.mock("@/contexts/user-info-context", () => ({ useUserInfo: () => null }));
vi.mock("@/services/favorite-products", () => ({
  addFavoriteProduct: vi.fn(),
  deleteFavoriteProduct: vi.fn(),
  existsFavoriteProduct: vi.fn(),
}));
vi.mock("@/components/ui/popup", () => ({ default: { alert: vi.fn() } }));
vi.mock("./product-gallery", () => ({ default: () => null }));
const sku = (id: number, value: string): ProductSku => ({
  id,
  productId: 1,
  name: value,
  price: "19.99",
  stocks: 6,
  limits: 3,
  pictureUrl: "/sample.png",
  gallery: [],
  attributes: [{ name: "颜色", value }],
});
const product: DetailProduct = {
  id: 1,
  name: "测试商品",
  pictureUrl: "/sample.png",
  staticDetails: null,
  skus: [sku(2, "红色"), sku(3, "蓝色")],
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  mocks.addToCart.mockResolvedValue(undefined);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render(
  props: {
    nativeRequired?: boolean;
    nativeAvailable?: boolean;
  } = {},
) {
  await act(async () =>
    root.render(
      <ProductProvider product={product}>
        <ProductContent {...props} />
      </ProductProvider>,
    ),
  );
}
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((el) => el.textContent?.trim() === name);
const link = (name: string) =>
  [...host.querySelectorAll("a")].find((el) => el.textContent?.trim() === name);
it("未配置定制的商品保留普通购买和加购流程", async () => {
  await render();
  expect(link("开始定制")).toBeUndefined();
  expect(link("试用定制预览")).toBeUndefined();
  await act(async () => button("加入购物车")!.click());
  expect(mocks.addToCart).toHaveBeenCalledWith(
    expect.objectContaining({
      productId: 1,
      skuId: 2,
      price: "19.99",
      quantity: 1,
      checked: true,
      stocks: 6,
    }),
  );
  expect(mocks.push).toHaveBeenCalledWith("/cart/success/" + encodeURIComponent("测试商品 红色"));
});
it("published native preview replaces ordinary purchase for every SKU; never opens checkout", async () => {
  await render({ nativeRequired: true, nativeAvailable: true });
  expect(button("加入购物车")).toBeUndefined();
  expect(link("开始定制")?.getAttribute("href")).toBe("/products/1/customize?sku=2");
  await act(async () => button("蓝色")!.click());
  expect(link("开始定制")?.getAttribute("href")).toBe("/products/1/customize?sku=3");
  expect(button("加入购物车")).toBeUndefined();
  await render({ nativeRequired: true, nativeAvailable: false });
  expect(link("开始定制")).toBeUndefined();
  expect(button("定制暂不可用")?.disabled).toBe(true);
  expect(button("加入购物车")).toBeUndefined();
});
it("普通商品切换规格后仍可加购", async () => {
  await render();
  await act(async () => button("蓝色")!.click());
  expect(button("加入购物车")).toBeDefined();
  expect(link("开始定制")).toBeUndefined();
});
