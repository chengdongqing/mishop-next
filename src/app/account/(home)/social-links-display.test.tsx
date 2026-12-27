import { expect, it, vi } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import SocialLinks from "./social-links";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("./social-link-action", () => ({ startSocialLink: vi.fn() }));
it("仅已绑定渠道显示状态图标；未绑定渠道仅读屏保留文案", () => {
  const result = renderToStaticMarkup(
    <SocialLinks
      links={[
        { provider: "github", linked: true, configured: true },
        { provider: "google", linked: false, configured: true },
        { provider: "wechat", linked: false, configured: false },
        { provider: "alipay", linked: false, configured: false },
      ]}
    />,
  );
  expect((result.match(/role="img" aria-label="shopHome.socialLinked"/g) || []).length).toBe(1);
  expect(result).toContain('title="shopHome.socialLinked"');
  expect(result).toContain("size-2 shrink-0 rounded-full bg-[var(--color-success)]");
  expect((result.match(/class="sr-only">shopHome.unbound/g) || []).length).toBe(3);
  expect(result).toContain('aria-label="GitHub shopHome.socialUnbindAction"');
  expect(result).toContain('aria-label="Google shopHome.socialBindAction"');
});
