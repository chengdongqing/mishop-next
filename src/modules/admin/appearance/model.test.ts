// @vitest-environment jsdom
import { expect, it, vi } from "vite-plus/test";
import { runInNewContext } from "node:vm";
import {
  ADMIN_APPEARANCE_BOOTSTRAP,
  adminAppearanceScope,
  parseAdminAppearance,
  resolveAdminAppearance,
} from "./model";

it("classifies only the admin route and local admin auth callback", () => {
  expect(adminAppearanceScope("/admin", null)).toBe("admin");
  expect(adminAppearanceScope("/admin/products", null)).toBe("admin");
  expect(adminAppearanceScope("/administrator", null)).toBeNull();
  expect(adminAppearanceScope("/auth/signin/phone", "/admin?from=foo")).toBe("login");
  expect(adminAppearanceScope("/auth/signin", "/cart/checkout")).toBeNull();
  expect(adminAppearanceScope("/auth/signin", "//evil.invalid/admin")).toBeNull();
  expect(adminAppearanceScope("/auth/signin", "/admin/../../products")).toBeNull();
  expect(adminAppearanceScope("/products/1", "/admin")).toBeNull();
  expect(parseAdminAppearance("invalid")).toBe("system");
  expect(resolveAdminAppearance("system", true)).toBe("dark");
  expect(resolveAdminAppearance("light", true)).toBe("light");
});

it("uses shared theme preference before paint and scopes admin decorations", () => {
  const media = vi.fn(() => ({ matches: true }));
  vi.stubGlobal("matchMedia", media);
  const root = document.documentElement;
  try {
    const paths = [
      ["/admin/products", null, "admin", "dark"],
      ["/auth/signin?callback=%2Fadmin%2Forders", "light", "login", "light"],
      ["/auth/signin?callback=%2Fcart", "dark", null, null],
      ["/", "dark", null, null],
    ] as const;
    for (const [path, pref, scope, theme] of paths) {
      history.replaceState(null, "", path);
      delete root.dataset.mishopAdminTheme;
      delete root.dataset.mishopAdminScope;
      if (pref) root.dataset.theme = pref;
      else delete root.dataset.theme;
      runInNewContext(ADMIN_APPEARANCE_BOOTSTRAP, {
        location,
        URLSearchParams,
        URL,
        localStorage,
        matchMedia,
        document,
      });
      expect(root.dataset.mishopAdminScope ?? null).toBe(scope);
      expect(root.dataset.mishopAdminTheme ?? null).toBe(theme);
    }
  } finally {
    delete root.dataset.mishopAdminTheme;
    delete root.dataset.mishopAdminScope;
    delete root.dataset.theme;
    root.classList.remove("dark");
    history.replaceState(null, "", "/");
    vi.unstubAllGlobals();
  }
});
