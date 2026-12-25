import { expect, it, vi } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import { adminLayoutTokens } from "@/components/admin/workspace";
import AdminLayout from "./layout";

const mocks = vi.hoisted(() => ({ database: vi.fn(), user: vi.fn(async () => undefined) }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: mocks.user }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: mocks.database }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin", forbidden: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "zh-CN" }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/components/layout/admin-appearance", () => ({ AdminAppearanceSwitch: () => null }));
vi.mock("@/components/ui/language-picker", () => ({ default: () => null }));
vi.mock("./account-menu", () => ({ default: () => null }));

it("uses the installed shared shell while retaining MiShop header/footer and authorization boundary", async () => {
  const markup = renderToStaticMarkup(await AdminLayout({ children: <h1>运营总览</h1> }));
  expect(adminLayoutTokens).toEqual({
    maxWidth: 1226,
    headerHeight: 64,
    sidebarWidth: 200,
    mainPaddingInline: 28,
    mainPaddingBlock: 32,
    footerPaddingBlock: 20,
  });
  expect(markup.match(/<header\b/g)).toHaveLength(1);
  expect(markup.match(/<footer\b/g)).toHaveLength(1);
  expect(markup).toContain("data-admin-layout");
  expect(markup).toContain("data-admin-header-inner");
  expect(markup).toContain("data-admin-frame");
  expect(markup).toContain("data-admin-main");
  expect(markup).toContain('href="#admin-main"');
  expect(markup).toContain("小米商城");
  expect(markup).toContain("小米为发烧而生");
  expect(markup).toContain("运营总览");
  expect(mocks.database).not.toHaveBeenCalled();
});
