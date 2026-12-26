// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductTable from "./product-table";
import CheckoutProducts from "./checkout/products";
import ProductList from "@/app/(shop)/orders/[id]/product-list";
import type { CartProduct } from "@/types/product";
import type { OrderItem } from "@/types/order";

const mocks = vi.hoisted(() => ({ products: [] as CartProduct[], noop: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("@/contexts/cart-context", () => ({
  useCart: () => ({
    products: mocks.products,
    selectedProducts: mocks.products,
    refreshQuotes: mocks.noop,
    setAllChecked: mocks.noop,
    removeFromCart: mocks.noop,
    acceptPrice: mocks.noop,
    setChecked: mocks.noop,
    modifyCount: mocks.noop,
  }),
}));
vi.mock("@/components/ui/popup", () => ({ default: { alert: mocks.noop } }));
const custom: CartProduct = {
  id: 1,
  skuId: 2,
  productId: 3,
  productName: "Pet mug",
  skuName: "Blue",
  fullName: "Pet mug Blue",
  pictureUrl: "/mug.png",
  price: "20",
  quantity: 2,
  checked: true,
  subtotal: "40",
  stocks: 5,
  customizationFee: "3.00",
  printTestOnly: true,
  printTestReason: "print_unverified",
  customization: {
    version: 1,
    campaignId: 11,
    podProductId: 12,
    designRevision: "a".repeat(64),
    selections: { opaque: "a".repeat(32) },
    display: [
      { label: "Name", value: "Luna" },
      { label: "Photo", value: "已上传图片" },
      { label: "Pattern", value: "Flower" },
    ],
  },
};
const normal: CartProduct = {
  ...custom,
  id: 2,
  skuId: 4,
  productName: "Phone",
  skuName: "Red",
  fullName: "Phone Red",
  customization: undefined,
  customizationFee: undefined,
  printTestOnly: undefined,
  printTestReason: undefined,
};
const orderItem: OrderItem = { ...custom, productSlug: null, subtotal: "40" };
it("actual cart, checkout and order detail list consume the same immutable summary without changing quantities or normal merchandise", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  mocks.products = [custom, normal];
  try {
    const surfaces = [
      <ProductTable />,
      <CheckoutProducts products={mocks.products} />,
      <ProductList
        products={[
          orderItem,
          {
            ...orderItem,
            id: 2,
            customization: undefined,
            customizationFee: undefined,
            printTestOnly: undefined,
            printTestReason: undefined,
          },
        ]}
        locale="en"
      />,
    ];
    for (const surface of surfaces) {
      await act(() => root.render(surface));
      const summaries = host.querySelectorAll("[data-customization-summary]");
      expect(summaries).toHaveLength(1);
      expect(summaries[0].textContent).toContain("Luna");
      expect(summaries[0].textContent).toContain("Image uploaded");
      expect(summaries[0].textContent).toContain("Flower");
      expect(summaries[0].textContent).toContain("¥6");
      expect(summaries[0].textContent).toContain("Print validation failed");
      expect(host.textContent).not.toContain("a".repeat(32));
      expect(summaries[0].querySelector("img")).toBeNull();
      expect(mocks.noop).not.toHaveBeenCalled();
    }
  } finally {
    await act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
