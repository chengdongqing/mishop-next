// @vitest-environment jsdom
import { act } from "react";
import { runInNewContext } from "node:vm";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ThemeProvider } from "@/contexts/theme-context";
import ShopAppearanceSwitch from "./shop-appearance-switch";
import { ADMIN_APPEARANCE_BOOTSTRAP } from "@/modules/admin/appearance/model";

const { setUserTheme } = vi.hoisted(() => ({ setUserTheme: vi.fn(async () => {}) }));
vi.mock("@/services/theme", () => ({ setUserTheme }));
vi.mock("next-intl", () => ({ useLocale: () => "ar" }));

it("opens real RTL AntD Popover on click, changes shared theme, closes with Escape and restores focus", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const previous = document.documentElement.className;
  const shop = document.body.appendChild(document.createElement("div"));
  shop.className = "storefront";
  shop.dir = "rtl";
  const root = createRoot(shop);
  const trigger = () => shop.querySelector<HTMLButtonElement>('button[aria-label="المظهر"]')!;
  const control = () => shop.querySelector<HTMLButtonElement>('button[role="switch"]')!;
  try {
    await act(async () =>
      root.render(
        <ThemeProvider theme="system">
          <ShopAppearanceSwitch />
        </ThemeProvider>,
      ),
    );
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(control()).toBeNull();
    await act(async () => trigger().click());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(shop.querySelector(".ant-popover")).not.toBeNull();
    expect(shop.querySelector(".ant-popover-rtl")).not.toBeNull();
    expect(control().getAttribute("aria-checked")).toBe("true");
    expect(shop.querySelector('input[type="radio"][value="dark"]')).toBeNull();
    expect(shop.querySelector('input[type="radio"]')).toBeNull();
    expect(setUserTheme).not.toHaveBeenCalled();
    await act(async () => control().click());
    expect(setUserTheme).toHaveBeenCalledWith("light");
    expect(control().getAttribute("aria-checked")).toBe("false");
    const dark = shop.querySelector<HTMLInputElement>('input[type="radio"][value="dark"]')!;
    await act(async () => dark.click());
    expect(setUserTheme).toHaveBeenCalledWith("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.cookie).toContain("theme=dark");
    dark.focus();
    await act(async () =>
      dark.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger());
  } finally {
    await act(async () => root.unmount());
    shop.remove();
    document.documentElement.className = previous;
    delete document.documentElement.dataset.theme;
    document.cookie = "theme=; Path=/; Max-Age=0";
    vi.unstubAllGlobals();
  }
});

it("admin theme uses the shared arrowless AntD popup and canonical theme preference", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  host.dir = "rtl";
  const root = createRoot(host);
  const previous = document.documentElement.className;
  try {
    await act(async () =>
      root.render(
        <ThemeProvider theme="system">
          <ShopAppearanceSwitch admin />
        </ThemeProvider>,
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>('[data-header-setting="theme"]')!;
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await act(async () => trigger.click());
    const popup = host.querySelector(".mishop-header-settings-popover")!;
    expect(popup.classList.contains("ant-popover-rtl")).toBe(true);
    expect(popup.querySelector(".ant-popover-arrow")).toBeNull();
    expect(host.querySelector(".mishop-admin-appearance-panel")).toBeNull();
    const control = popup.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(control.getAttribute("aria-checked")).toBe("true");
    await act(async () => control.click());
    expect(control.getAttribute("aria-checked")).toBe("false");
    const dark = popup.querySelector<HTMLInputElement>('input[type="radio"][value="dark"]')!;
    await act(async () => dark.click());
    expect(setUserTheme).toHaveBeenLastCalledWith("dark");
    expect(document.cookie).toContain("theme=dark");
    await act(async () =>
      dark.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.className = previous;
    delete document.documentElement.dataset.theme;
    document.cookie = "theme=; Path=/; Max-Age=0";
    vi.unstubAllGlobals();
  }
});

it("retires legacy visual preferences while preserving the color mode and route", () => {
  const before = location.href;
  const root = document.documentElement;
  const previous = root.dataset.theme;
  const wasDark = root.classList.contains("dark");
  try {
    root.dataset.theme = "dark";
    localStorage.setItem("mishop.visual-style", "classic");
    sessionStorage.setItem("mishop.visual-preview", "classic");
    localStorage.setItem("mishop.admin.products.view", "grid");
    history.replaceState({ page: 2 }, "", "/products?ui=classic&page=2#details");
    runInNewContext(ADMIN_APPEARANCE_BOOTSTRAP, {
      location,
      URL,
      URLSearchParams,
      history,
      document,
      localStorage,
      sessionStorage,
    });
    expect(localStorage.getItem("mishop.visual-style")).toBeNull();
    expect(sessionStorage.getItem("mishop.visual-preview")).toBeNull();
    expect(localStorage.getItem("mishop.admin.products.view")).toBe("grid");
    expect(root.classList.contains("dark")).toBe(true);
    expect(location.search + location.hash).toBe("?page=2#details");
    expect(history.state).toEqual({ page: 2 });
  } finally {
    if (previous === undefined) delete root.dataset.theme;
    else root.dataset.theme = previous;
    root.classList.toggle("dark", wasDark);
    history.replaceState(null, "", before);
    localStorage.removeItem("mishop.admin.products.view");
  }
});
