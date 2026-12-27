// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductTable from "./product-table";
import CheckoutProducts from "./checkout/products";
import ProductList from "@/app/(shop)/(account-center)/orders/[id]/product-list";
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
vi.mock("@/components/ui/shop-dialog", () => ({ default: { alert: mocks.noop } }));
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
  customizationPhotoIds: ["ab".repeat(16)],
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
  customizationPhotoIds: undefined,
};
const orderItem: OrderItem = { ...custom, id: 1, productSlug: null, subtotal: "40" };
it("actual cart, checkout and order detail list consume the same immutable summary without changing quantities or normal merchandise", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  mocks.products = [custom, normal];
  try {
    const surfaces = [
      <ProductTable key="cart" />,
      <CheckoutProducts key="checkout" products={mocks.products} />,
      <ProductList
        key="order"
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
      await act(async () => root.render(surface));
      const summaries = host.querySelectorAll("[data-customization-summary]");
      expect(summaries).toHaveLength(1);
      expect(summaries[0].textContent).toContain("Luna");
      expect(summaries[0].textContent).toContain("Image uploaded");
      expect(summaries[0].textContent).toContain("Flower");
      expect(summaries[0].textContent).toContain("¥6");
      expect(summaries[0].textContent).not.toContain("Print validation failed");
      expect(summaries[0].textContent).not.toContain("simulation");
      expect(summaries[0].querySelector('[role="status"]')).toBeNull();
      expect(host.textContent).not.toContain("a".repeat(32));
      const photoRow = Array.from(summaries[0].querySelectorAll("dt")).find(
        (entry) => entry.textContent === "Photo",
      )?.parentElement;
      const thumbnail = new URL(
        photoRow?.querySelector("img")?.getAttribute("src") ?? "",
        location.href,
      );
      expect(thumbnail.origin).toBe(location.origin);
      expect(thumbnail.pathname).toBe(
        `/api/customization/buyer-uploads/${"ab".repeat(16)}/preview`,
      );
      expect(photoRow?.querySelector("button")?.getAttribute("aria-label")).toBe(
        "Preview uploaded image 1",
      );
      expect(mocks.noop).not.toHaveBeenCalled();
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
