// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import Header from "../header";
import CartLoading from "./(cart)/loading";
import CheckoutLoading from "./checkout/loading";
import PaymentLoading from "../orders/pay/(payment)/loading";

const fixture = vi.hoisted(() => ({
  pathname: "/cart",
  locale: "en",
  products: [] as { id: number }[],
}));
vi.mock("next/navigation", () => ({ usePathname: () => fixture.pathname }));
vi.mock("next-intl", () => ({ useLocale: () => fixture.locale }));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ products: fixture.products }) }));
vi.mock("@/components/layout/shop-language-dialog", () => ({
  default: () => <button aria-label="Language" />,
}));
vi.mock("@/components/layout/shop-appearance-switch", () => ({
  default: () => <button aria-label="Theme" />,
}));
vi.mock("@/components/layout/user-navs", () => ({ default: () => <li>Account</li> }));
vi.mock("@/components/ui/mi-logo", () => ({ default: () => <a href="/">Home</a> }));
vi.mock("../header/nav-bar", () => ({ default: () => <div data-full-nav /> }));
vi.mock("../header/top-bar", () => ({ default: () => <div data-top-bar /> }));

it("keeps the real shared mini header mounted while only cart and checkout bodies load", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const navsPromise = Promise.resolve([]);
  const hotNamesPromise = Promise.resolve([]);
  const header = <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} />;
  const t = createShopT("en");
  try {
    await act(async () =>
      root.render(
        <>
          {header}
          <CartLoading />
        </>,
      ),
    );
    const realHeader = host.querySelector("header")!;
    expect(realHeader.querySelector("h2")?.textContent).toBe(t("shop.cartTitle"));
    expect(realHeader.querySelector('button[aria-label="Language"]')).not.toBeNull();
    expect(realHeader.querySelector('button[aria-label="Theme"]')).not.toBeNull();
    expect(realHeader.textContent).toContain("Account");
    expect(host.querySelectorAll("header")).toHaveLength(1);
    expect(host.querySelectorAll("[data-cart-row-skeleton]")).toHaveLength(3);
    const cartRow = host.querySelector("[data-cart-row-skeleton]")!;
    expect(cartRow.children).toHaveLength(7);
    expect(host.querySelector("[data-cart-total-skeleton]")).not.toBeNull();

    fixture.products = [{ id: 1 }];
    fixture.pathname = "/cart/checkout";
    await act(async () =>
      root.render(
        <>
          <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} />
          <CheckoutLoading />
        </>,
      ),
    );
    expect(host.querySelector("header")).toBe(realHeader);
    expect(host.querySelectorAll("header")).toHaveLength(1);
    expect(realHeader.querySelector("h2")?.textContent).toBe(t("shop.confirmOrder"));
    expect(realHeader.hasAttribute("data-shop-header-scroll-away")).toBe(true);
    expect(host.querySelector("[data-cart-table-skeleton]")).toBeNull();
    expect(host.querySelector("[data-checkout-address-skeleton]")?.children).toHaveLength(4);
    expect(host.querySelector("[data-checkout-products-skeleton]")).not.toBeNull();
    expect(host.querySelector("[data-checkout-shipping-skeleton]")).not.toBeNull();
    expect(host.querySelector("[data-checkout-summary-skeleton]")).not.toBeNull();
    expect(host.querySelector("[data-checkout-actions-skeleton]")).not.toBeNull();
    expect(host.querySelector("[data-checkout-body-skeleton] button")).toBeNull();
    expect(host.querySelector("[data-full-nav]")).toBeNull();
    fixture.pathname = "/orders/pay";
    await act(async () =>
      root.render(
        <>
          <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} />
          <PaymentLoading />
        </>,
      ),
    );
    expect(host.querySelector("header")).toBe(realHeader);
    expect(host.querySelectorAll("header")).toHaveLength(1);
    expect(realHeader.querySelector("h2")?.textContent).toBe(t("shop.payOrder"));
    expect(realHeader.hasAttribute("data-shop-header-scroll-away")).toBe(false);
    expect(host.querySelector('[data-shop-skeleton="payment"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    fixture.pathname = "/cart";
    fixture.locale = "en";
    fixture.products = [];
    host.remove();
    vi.unstubAllGlobals();
  }
});
