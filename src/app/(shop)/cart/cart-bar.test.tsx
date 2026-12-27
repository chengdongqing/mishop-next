// @vitest-environment jsdom
import { act, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import CartBar from "./cart-bar";
import type { CartProduct } from "@/types/product";

const valid: CartProduct = {
  id: 1,
  productId: 1,
  skuId: 2,
  productName: "Mug",
  skuName: "Blue",
  fullName: "Mug Blue",
  pictureUrl: "/a",
  quantity: 1,
  checked: true,
  price: "9.99",
  stocks: 5,
};
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  toast: vi.fn(),
  products: [] as CartProduct[],
  saving: false,
  loggedIn: true,
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/contexts/user-info-context", () => ({
  useUserInfo: () => (mocks.loggedIn ? { id: 1 } : null),
}));
vi.mock("@/hooks/useElementVisible", () => ({ default: () => false }));
vi.mock("@/components/ui/toast", () => ({ default: { error: mocks.toast } }));
vi.mock("@/components/ui/shop-dialog", () => ({ default: { confirm: vi.fn() } }));
vi.mock("@/contexts/cart-context", () => ({
  useCart: () => ({
    selectedCount: mocks.products.length,
    selectedProducts: mocks.products,
    selectedAmount: "9.99",
    removeSelected: vi.fn(),
    isSaving: mocks.saving,
  }),
}));

let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.products = [valid];
  mocks.saving = false;
  mocks.loggedIn = true;
  mocks.push.mockImplementation(() => {});
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const button = () =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "去结算")!;

it("shows the existing button spinner and prevents a second click while real navigation remains pending", async () => {
  let ready = false,
    resolve!: () => void;
  const pending = new Promise<void>((r) => {
    resolve = () => {
      ready = true;
      r();
    };
  });
  function RouteContent({ navigating }: { navigating: boolean }) {
    if (navigating && !ready) throw pending;
    return <div data-route-ready={String(navigating)} />;
  }
  function Harness() {
    const [navigating, setNavigating] = useState(false);
    mocks.push.mockImplementation(() => setNavigating(true));
    return (
      <Suspense fallback={<div>Loading route</div>}>
        <CartBar />
        <RouteContent navigating={navigating} />
      </Suspense>
    );
  }
  await act(async () => root.render(<Harness />));
  expect(button().disabled).toBe(false);
  await act(async () => button().click());
  expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/cart/checkout");
  expect(button().getAttribute("aria-busy")).toBe("true");
  expect(button().disabled).toBe(true);
  await act(async () => button().click());
  expect(mocks.push).toHaveBeenCalledTimes(1);
  await act(async () => resolve());
  expect(button().getAttribute("aria-busy")).toBeNull();
  expect(button().disabled).toBe(false);
});
it("releases pending on navigation failure and retains guest login routing and invalid cart guards", async () => {
  mocks.push.mockImplementationOnce(() => {
    throw Error("network failure");
  });
  await act(async () => root.render(<CartBar />));
  await act(async () => button().click());
  expect(mocks.toast).toHaveBeenCalledWith("结算暂不可用，请稍后重试");
  expect(button().disabled).toBe(false);
  mocks.loggedIn = false;
  await act(async () => root.render(<CartBar />));
  await act(async () => button().click());
  expect(mocks.push).toHaveBeenLastCalledWith("/auth/signin?callback=%2Fcart");
  mocks.products = [{ ...valid, stocks: 0 }];
  await act(async () => root.render(<CartBar />));
  expect(button().disabled).toBe(true);
  await act(async () => button().click());
  expect(mocks.push).toHaveBeenCalledTimes(2);
});
