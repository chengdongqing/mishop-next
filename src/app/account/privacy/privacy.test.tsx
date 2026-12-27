// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import Privacy from "./privacy";

const { deleteUser, replace } = vi.hoisted(() => ({
  deleteUser: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@/services/users", () => ({ deleteUser }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("注销确认框只在客户端打开，成功后卸载并导航到登录页", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    expect(renderToString(<Privacy action="delete" />)).not.toContain("<dialog");
    await act(async () => root.render(<Privacy />));
    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent?.includes("shopHome.deleteAccount"))!
        .click();
    });
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    deleteUser.mockResolvedValue({ ok: true, data: null });
    await act(async () => {
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
      );
      buttons.find((b) => b.textContent?.trim() === "shopHome.deleteAccount")!.click();
    });
    expect(deleteUser).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith("/auth/signin");
    // Simulate the account route unmount after router.replace.
    await act(async () => root.render(null));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
