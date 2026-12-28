// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { readFileSync } from "node:fs";
import AccountMenu from "./account-menu";
import { signOut } from "@/services/auth";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@/services/auth", () => ({ signOut: vi.fn() }));
vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("renders a compact text-only account popover and preserves a real logout error", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<AccountMenu name="MiShop" position="Owner" />));
    const trigger = host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
    expect(trigger.textContent).toContain("MiShop");
    expect(trigger.textContent).toContain("Owner");
    expect(trigger.querySelector("img")).toBeNull();
    expect(trigger.querySelectorAll("svg")).toHaveLength(2);
    expect(trigger.querySelector("[data-admin-account-icon]")).not.toBeNull();
    expect(trigger.className).toContain("text-end");
    expect(host.querySelector(".ant-popover")).toBeNull();
    await act(async () => trigger.click());
    const popover = host.querySelector<HTMLDivElement>(".mishop-header-settings-popover")!;
    expect(popover).not.toBeNull();
    expect(popover.className).toContain("ant-popover-rtl");
    expect(popover.style.width).toBe("100%");
    expect(popover.querySelector(".ant-popover-arrow")).toBeNull();
    const panel = popover.querySelector<HTMLDivElement>('[role="dialog"]')!;
    expect(panel.id).toBe(trigger.getAttribute("aria-controls"));
    expect(panel.querySelector("div")?.className).toContain("text-center");
    expect(panel.querySelectorAll("svg, img")).toHaveLength(0);
    expect(panel.textContent).not.toContain("header.logoutNote");
    expect(panel.querySelectorAll("a")).toHaveLength(2);
    for (const link of panel.querySelectorAll("a")) {
      expect(link.classList.contains("header-account-option")).toBe(true);
      expect(link.classList.contains("header-account-option-danger")).toBe(false);
    }
    expect(panel.querySelector("button")?.classList.contains("header-account-option-danger")).toBe(
      true,
    );
    vi.mocked(signOut).mockRejectedValueOnce(new Error("synthetic failure"));
    await act(async () => panel.querySelector("button")!.click());
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(panel.querySelector('[role="alert"]')?.textContent).toBe("header.logoutError");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await act(async () =>
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    await act(async () => trigger.click());
    await act(async () =>
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("account anchors and language buttons share explicit theme colors, with a separate danger action", () => {
  const css = readFileSync("src/styles/admin-appearance.css", "utf8");
  expect(css).toMatch(
    /\.header-language-option,\s*\.mishop-header-settings-popover \.header-account-option \{[^}]*color: var\(--color-text-primary\)/,
  );
  expect(css).toMatch(
    /\.header-language-option:not\(:disabled\):hover,\s*\.mishop-header-settings-popover \.header-account-option:not\(:disabled\):hover \{[^}]*color: var\(--action-text\)/,
  );
  expect(css).toMatch(
    /\.mishop-header-settings-popover \.header-account-option-danger \{\s*color: var\(--color-error\)/,
  );
});

it("account hover remains open across trigger and popup, then closes without stealing focus", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const outside = document.body.appendChild(document.createElement("button"));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const move = (from: HTMLElement, to: HTMLElement) => {
    from.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: to }));
    to.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: from }));
  };
  try {
    await act(async () => root.render(<AccountMenu name="MiShop" position="Owner" />));
    const trigger = host.querySelector<HTMLButtonElement>("[data-header-setting=account]")!;
    outside.focus();
    await act(async () => {
      move(outside, trigger);
      await wait(90);
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(outside);
    const popup = host.querySelector<HTMLDivElement>(".mishop-header-settings-popover")!;
    await act(async () => {
      move(trigger, popup);
      await wait(250);
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const action = popup.querySelector<HTMLAnchorElement>("a")!;
    await act(async () => {
      move(popup, action);
      await wait(250);
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      move(action, outside);
      await wait(250);
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    outside.remove();
    vi.unstubAllGlobals();
  }
});

it("uses unlayered hand cursor styling for the account trigger and all enabled items", () => {
  const css = readFileSync("src/styles/admin-appearance.css", "utf8");
  expect(css).toMatch(
    /button\[data-header-setting="account"\]:not\(:disabled\),\s*\.mishop-header-settings-popover \.header-account-option:not\(:disabled\) \{\s*cursor: pointer;/,
  );
  expect(css).toMatch(
    /button\[data-header-setting="account"\] \*,\s*\.mishop-header-settings-popover \.header-account-option \* \{\s*cursor: inherit;/,
  );
  expect(css).toMatch(/header-account-option:disabled \{\s*cursor: wait;/);
});
