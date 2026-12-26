// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { LocalePreferenceProvider } from "@/contexts/locale-preference-context";
import LanguagePicker, { AuthLanguagePicker } from "./language-picker";
const setLocale = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/account",
  useRouter: () => ({ refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/services/locale", () => ({ setUserLocale: setLocale }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));
it("customer account uses the shared storefront locale dropdown with native names, active selection and canonical action", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <LocalePreferenceProvider preference="ar">
          <AuthLanguagePicker />
        </LocalePreferenceProvider>,
      ),
    );
    expect(host.querySelector("select")).toBeNull();
    expect(host.querySelector("[role=combobox]")).toBeNull();
    const trigger = host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
    expect(trigger.getAttribute("aria-label")).toBe("اختر لغة الواجهة");
    expect(trigger.textContent).toBe("");
    expect(trigger.querySelector("svg")).not.toBeNull();
    expect(host.querySelector(".ant-popover")).toBeNull();
    // Language remains click-only even though the account popup supports hover.
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await act(async () => trigger.click());
    expect(host.querySelector(".ant-popover-rtl")).not.toBeNull();
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>("[data-locale-option]"));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual([
      "اتباع لغة النظام",
      "简体中文",
      "繁體中文",
      "English",
      "العربية",
    ]);
    expect(buttons[4].getAttribute("aria-pressed")).toBe("true");
    await act(async () => buttons[3].click());
    expect(setLocale).toHaveBeenCalledWith("en");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    await act(async () =>
      root.render(
        <LocalePreferenceProvider preference="ar">
          <LanguagePicker admin />
        </LocalePreferenceProvider>,
      ),
    );
    const admin = host.querySelector<HTMLButtonElement>('[data-header-setting="language"]')!;
    expect(admin.getAttribute("aria-label")).toBe("اللغة");
    expect(admin.textContent).toBe("");
    await act(async () => admin.click());
    expect(host.querySelector(".ant-popover-rtl")).not.toBeNull();
    expect(host.querySelector(".mishop-header-settings-popover .ant-popover-arrow")).toBeNull();
    const selected = host.querySelector<HTMLButtonElement>(
      '[data-locale-option][aria-pressed="true"]',
    )!;
    expect(selected.textContent?.trim()).toBe("العربية");
    selected.focus();
    await act(async () =>
      selected.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(admin.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(admin);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
