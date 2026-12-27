// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import type { Order } from "@/types/order";
import FilterBar from "./filter-bar";
import OrderList from "./order-list";

const mocks = vi.hoisted(() => ({ locale: "zh-CN", replace: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams("page=2&q1=sample"),
}));
vi.mock("./action-group", () => ({ default: () => null }));
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  mocks.replace.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
it.each(["zh-CN", "zh-TW", "en", "ar"])(
  "all order status controls remain single-line in %s",
  async (locale) => {
    mocks.locale = locale;
    await act(async () => root.render(<FilterBar />));
    const buttons = [...host.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];
    expect(buttons).toHaveLength(8);
    expect(buttons.every((button) => button.classList.contains("whitespace-nowrap"))).toBe(true);
    expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
    await act(async () => buttons[buttons.length - 1].click());
    expect(mocks.replace).toHaveBeenCalledWith("/orders?q1=sample&status=refunded");
  },
);
it("uses original product image URL and renders a controlled placeholder if loading fails", async () => {
  mocks.locale = "zh-CN";
  const pictureUrl = "https://example.test/mock-product.jpg";
  const order: Order = {
    id: 1,
    orderNumber: "test",
    productsCount: 1,
    productsAmount: "12.00",
    shippingFee: "0",
    discountAmount: "0",
    payableAmount: "12.00",
    recipientName: "测试",
    recipientPhone: "",
    recipientAddress: "",
    paymentMethod: null,
    paymentTime: null,
    paymentOrderNumber: null,
    expressCompany: null,
    expressNumber: null,
    isReviewed: false,
    status: OrderStatus.PENDING_PAYMENT,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    items: [
      {
        id: 11,
        productId: 3,
        productName: "示例",
        productSlug: null,
        skuId: 4,
        skuName: "黑色",
        pictureUrl,
        price: "12.00",
        quantity: 1,
        subtotal: "12.00",
      },
    ],
  };
  await act(async () =>
    root.render(
      <OrderList
        orders={[order]}
        request={{ page: 2, size: 10, status: undefined, keyword: "fixture" }}
      />,
    ),
  );
  expect(host.querySelector("li")?.classList.contains("shop-card")).toBe(true);
  const image = host.querySelector("img")!;
  expect(image.getAttribute("src")).toBe(pictureUrl);
  await act(async () => image.dispatchEvent(new Event("error")));
  expect(host.querySelector("img")).toBeNull();
  expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("示例 黑色");
});

it.each(["en", "ar"])(
  "order search uses shared theme focus and preserves form submission in %s",
  async (locale) => {
    mocks.locale = locale;
    await act(async () => root.render(<FilterBar />));
    const input = host.querySelector<HTMLInputElement>('input[name="q1"]')!;
    const form = input.form!;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(input.value).toBe("sample");
    expect(form.classList.contains("focus-within:border-[var(--color-focus)]")).toBe(true);
    expect(form.classList.contains("focus-within:shadow-[0_0_0_1px_var(--color-focus)]")).toBe(
      true,
    );
    expect(submit.classList.contains("border-s")).toBe(true);
    expect(submit.className).toContain("focus-visible:bg-[var(--color-bg-secondary)]");
    input.focus();
    expect(document.activeElement).toBe(input);
    input.value = "new order";
    await act(async () => form.requestSubmit(submit));
    expect(mocks.replace).toHaveBeenCalledWith("/orders?q1=new+order");
  },
);
