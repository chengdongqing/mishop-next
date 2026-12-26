import { expect, it, vi } from "vite-plus/test";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { PassThrough } from "node:stream";
import { AdminFooter, adminLayoutTokens } from "@/components/admin/workspace";
import AdminLayout from "./layout";

const mocks = vi.hoisted(() => ({ database: vi.fn(), user: vi.fn(async () => undefined) }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: mocks.user }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: mocks.database }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  forbidden: vi.fn(),
  useServerInsertedHTML: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale: async () => "zh-CN" }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/components/layout/shop-appearance-switch", () => ({
  default: ({ admin }: { admin?: boolean }) => (
    <span data-testid={admin ? "admin-shared-theme" : "shop-shared-theme"} />
  ),
}));
vi.mock("@/components/ui/language-picker", () => ({ default: () => null }));
vi.mock("./account-menu", () => ({ default: () => null }));
// The real document depends on Next request headers and preference providers.
// Render its async admin child instead, with the request/auth mocks above.
vi.mock("@/components/layout/dynamic-root-document", () => ({
  default: ({ children }: { children: ReactNode }) => children,
  rootMetadata: {},
  rootViewport: {},
}));

function renderAdmin(children: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    const target = new PassThrough();
    let html = "";
    target.setEncoding("utf8");
    target.on("data", (chunk: string) => {
      html += chunk;
    });
    target.on("error", reject);
    target.on("end", () => resolve(html));
    const stream = renderToPipeableStream(<AdminLayout>{children}</AdminLayout>, {
      onAllReady: () => stream.pipe(target),
      onError: reject,
    });
  });
}

it("uses the installed shared shell while retaining MiShop header/footer and authorization boundary", async () => {
  const markup = await renderAdmin(<h1>运营总览</h1>);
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
  expect(markup).toContain("admin-shared-theme");
  expect(markup).toContain("data-admin-frame");
  expect(markup).toContain("data-admin-main");
  expect(markup).toContain('href="#admin-main"');
  expect(markup).toContain("小米商城");
  const footer = markup.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  expect(footer).toContain(`<bdi>© ${new Date().getFullYear()} 小米科技</bdi>`);
  expect(footer).not.toContain("<img");
  expect(footer).not.toContain("运营工作台");

  expect(footer).not.toContain("mi.com");
  expect(markup).toContain("运营总览");
  expect(mocks.database).not.toHaveBeenCalled();
});

it("shared footer renders one plain text label with RTL direction", () => {
  const markup = renderToStaticMarkup(
    <div dir="rtl">
      <AdminFooter details={<bdi>© 2026 小米科技</bdi>} />
    </div>,
  );
  expect(markup.match(/<footer\b/g)).toHaveLength(1);
  expect(markup).toContain('dir="rtl"');
  expect(markup).toContain("<bdi>© 2026 小米科技</bdi>");
  expect(markup.match(/<p\b/g)).toHaveLength(1);
  expect(markup).not.toContain("<img");
  expect(markup).not.toContain("<a ");
  expect(markup).not.toContain("footerIdentity");
});
