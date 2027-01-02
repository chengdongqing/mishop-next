import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import SystemSettings from "./page";
const mocks = vi.hoisted(() => ({
  permission: vi.fn(async () => 1),
  engine: vi.fn(async () => "svg"),
  appearance: vi.fn(async () => ({ mode: "off", startsAt: null, endsAt: null })),
  seo: vi.fn(async () => ({
    siteTitle: "Title",
    metaTitle: "Description",
    metaDescription: "Meta",
  })),
}));
vi.mock("@/modules/admin/catalog", () => ({ requireAdminPermission: mocks.permission }));
vi.mock("@/i18n/admin/server", () => ({ getAdminT: async () => (key: string) => key }));
vi.mock("@/modules/storefront/appearance", () => ({
  readStorefrontAppearance: mocks.appearance,
  readArtworkEngine: mocks.engine,
}));
vi.mock("@/modules/storefront/seo", () => ({ readSeo: mocks.seo }));
vi.mock("./seo-form", () => ({ default: () => <div data-testid="seo-settings" /> }));
vi.mock("./appearance-form", () => ({ default: () => <div data-testid="appearance-settings" /> }));
vi.mock("./engine-form", () => ({
  default: ({ initial }: { initial: string }) => <div data-testid="engine-settings">{initial}</div>,
}));
it("renders global engine alongside SEO and appearance settings", async () => {
  const html = renderToStaticMarkup(await SystemSettings());
  expect(mocks.permission).toHaveBeenCalledWith("canManageAppearance", "/admin/system/settings");
  expect(mocks.appearance).toHaveBeenCalledTimes(1);
  expect(mocks.seo).toHaveBeenCalledTimes(1);
  expect(html).toContain('data-testid="seo-settings"');
  expect(html).toContain('data-testid="appearance-settings"');
  expect(mocks.engine).toHaveBeenCalledTimes(1);
  expect(html).toContain('data-testid="engine-settings">svg');
  expect(html.indexOf('data-testid="seo-settings"')).toBeLessThan(
    html.indexOf('data-testid="engine-settings"'),
  );
  expect(html.indexOf('data-testid="engine-settings"')).toBeLessThan(
    html.indexOf('data-testid="appearance-settings"'),
  );
});
