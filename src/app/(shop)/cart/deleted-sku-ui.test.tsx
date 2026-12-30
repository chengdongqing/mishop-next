// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductTable from "./product-table";
import MiniCart from "../header/mini-cart";
import type { CartProduct } from "@/types/product";

const mocks = vi.hoisted(() => ({
  products: [] as CartProduct[],
  remove: vi.fn(async () => {}),
  noop: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/contexts/cart-context", () => ({
  useCart: () => ({
    products: mocks.products,
    selectedProducts: mocks.products.filter((p) => p.checked),
    totalCount: mocks.products.filter((p) => !p.skuDeleted).reduce((n, p) => n + p.quantity, 0),
    totalAmount: "12",
    refreshQuotes: mocks.noop,
    setAllChecked: mocks.noop,
    removeFromCart: mocks.remove,
    acceptPrice: mocks.noop,
    setChecked: mocks.noop,
    modifyCount: mocks.noop,
    isSaving: false,
    isLoading: false,
  }),
}));
vi.mock("@/components/ui/shop-dialog", () => ({
  default: { alert: mocks.noop, confirm: mocks.confirm },
}));
vi.mock("@/contexts/public-route-locale", () => ({
  PublicLink: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: ComponentProps<"img">) => <img src={src} alt={alt} />,
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

const normal: CartProduct = {
  id: 1,
  skuId: 10,
  productId: 20,
  productName: "手机",
  skuName: "黑色",
  fullName: "手机 黑色",
  pictureUrl: "/black.png",
  price: "12",
  quantity: 1,
  checked: true,
  stocks: 2,
};
const deleted: CartProduct = {
  ...normal,
  id: 2,
  skuId: 11,
  skuName: "旧透明",
  fullName: "手机 旧透明",
  pictureUrl: "",
  price: "18",
  quantity: 1,
  checked: false,
  skuDeleted: true,
  stocks: 0,
};

it("retains a removed SKU snapshot and explicit deletion affordance but prevents selection or quantity changes; other cart lines remain usable", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  mocks.products = [deleted, normal];
  mocks.remove.mockClear();
  mocks.confirm.mockImplementation(
    (_message: string, actions: { onOk: () => Promise<void> }) => void actions.onOk(),
  );
  try {
    await act(async () => root.render(<ProductTable />));
    const rows = [...host.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("手机 旧透明");
    expect(rows[0].textContent).toContain("规格已失效，请移除");
    expect(rows[0].querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled).toBe(true);
    expect(rows[0].querySelector('input[type="number"]')).toBeNull();
    expect(rows[0].querySelector("a")).toBeNull();
    expect(rows[1].querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled).toBe(false);
    expect(rows[1].querySelector('input[type="number"]')).not.toBeNull();
    expect(host.querySelector<HTMLInputElement>('thead input[type="checkbox"]')?.checked).toBe(
      true,
    );
    const remove = rows[0].querySelector<HTMLButtonElement>(
      'button[aria-label="删除手机 旧透明"]',
    )!;
    expect(remove.disabled).toBe(false);
    await act(async () => remove.click());
    expect(mocks.remove).toHaveBeenCalledWith(deleted);
    expect(mocks.noop).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("mini cart still shows a retained removed-only line even when purchasable item count is zero", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  mocks.products = [deleted];
  mocks.remove.mockClear();
  try {
    await act(async () => root.render(<MiniCart />));
    expect(host.querySelector("[data-shop-mini-cart-empty]")).toBeNull();
    const row = host.querySelector("[data-shop-mini-cart-item]")!;
    expect(row.textContent).toContain("规格已失效，请移除");
    const remove = row.querySelector<HTMLButtonElement>('button[aria-label="删除手机 旧透明"]')!;
    expect(remove.classList.contains("opacity-100")).toBe(true);
    await act(async () => remove.click());
    expect(mocks.remove).toHaveBeenCalledWith(deleted);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
