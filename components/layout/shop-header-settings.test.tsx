// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ThemeProvider } from "@/contexts/theme-context";
import TopBar from "@/app/(shop)/header/top-bar";
import MiniHeader from "./mini-header";

const { setUserTheme, setUserLocale } = vi.hoisted(() => ({
  setUserTheme: vi.fn(async () => {}),
  setUserLocale: vi.fn(async () => {}),
}));
vi.mock("@/services/theme", () => ({ setUserTheme }));
vi.mock("@/services/locale", () => ({ setUserLocale }));
vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/app/(shop)/header/mini-cart", () => ({
  default: () => <li>Mini cart</li>,
}));
vi.mock("./user-navs", () => ({
  default: ({ isCartHeader }: { isCartHeader?: boolean }) => (
    <li data-account={isCartHeader ? "mini" : "full"} />
  ),
}));
vi.mock("@/components/ui/mi-logo", () => ({
  default: () => <a href="/">Home</a>,
}));

it("shares storefront button geometry, order and actual RTL popovers across homepage and mini headers", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const previous = document.documentElement.className;
  const host = document.body.appendChild(document.createElement("div"));
  host.dir = "rtl";
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ThemeProvider theme="light">
          <div data-home-header>
            <TopBar />
          </div>
          <div data-mini-header>
            <MiniHeader title="Checkout" />
          </div>
        </ThemeProvider>,
      ),
    );
    for (const header of host.querySelectorAll("[data-home-header], [data-mini-header]")) {
      const buttons = Array.from(
        header.querySelectorAll<HTMLButtonElement>(".shop-header-setting [data-header-setting]"),
      );
      expect(buttons.map((button) => button.dataset.headerSetting)).toEqual(["language", "theme"]);
      expect(buttons.map((button) => button.className)).toEqual([
        "mishop-admin-appearance-trigger",
        "mishop-admin-appearance-trigger",
      ]);
      expect(buttons[0].closest("li")?.classList.contains("shop-topbar-setting")).toBe(
        header.hasAttribute("data-home-header"),
      );
      for (const button of buttons) {
        await act(async () => button.click());
        const popover = button
          .closest(".mishop-admin-appearance")
          ?.querySelector(".mishop-header-settings-popover");
        expect(button.getAttribute("aria-expanded")).toBe("true");
        expect(popover?.classList.contains("ant-popover-rtl")).toBe(true);
        expect(
          popover?.querySelector(
            button.dataset.headerSetting === "language"
              ? "[data-locale-option]"
              : '[role="switch"]',
          ),
        ).not.toBeNull();
        await act(async () =>
          popover
            ?.querySelector("button")
            ?.dispatchEvent(
              new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
            ),
        );
        expect(button.getAttribute("aria-expanded")).toBe("false");
      }
    }
    expect(host.querySelector("[data-mini-header] [data-account='mini']")).not.toBeNull();
    expect(host.querySelector("[data-home-header] [data-account='full']")).not.toBeNull();
    expect(setUserLocale).not.toHaveBeenCalled();
    expect(setUserTheme).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.className = previous;
    delete document.documentElement.dataset.theme;
    vi.unstubAllGlobals();
  }
});
