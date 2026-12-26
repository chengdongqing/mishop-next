import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import UserNavs from "./user-navs";
import type { User } from "@/types/user";
const state = vi.hoisted(() => ({ user: null as User | null }));
vi.mock("@/contexts/user-info-context", () => ({
  useUserInfo: () => state.user,
  useUserInfoStatus: () => (state.user ? "authenticated" : "guest"),
}));
vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("@/components/ui/shop-dialog", () => ({ default: {} }));
vi.mock("@/services/auth", () => ({ signOut: vi.fn() }));
vi.mock("@/hooks/useAuthCallback", () => ({ default: () => "" }));
const buyer = { id: 1, name: "Buyer", phone: "", avatarUrl: "/avatar.webp" };
it("只向实际有后台权限的已登录用户显示入口", () => {
  state.user = null;
  expect(renderToStaticMarkup(<UserNavs />)).not.toContain('href="/admin"');
  state.user = { ...buyer, canAccessAdmin: false };
  expect(renderToStaticMarkup(<UserNavs />)).not.toContain('href="/admin"');
  state.user = { ...buyer, canAccessAdmin: true };
  const html = renderToStaticMarkup(<UserNavs />);
  expect(html).toContain('href="/admin"');
  expect(html).toContain("shop.enterAdmin");
  const adminLink = html.match(/<a[^>]*>shop\.enterAdmin<\/a>/)?.[0];
  expect(adminLink).toContain('target="_blank"');
  expect(adminLink).toContain('rel="noopener noreferrer"');
});

it("leaves a logical start gap before sign in only in the guest mini header", () => {
  state.user = null;
  const cart = renderToStaticMarkup(<UserNavs isCartHeader />);
  expect(cart).toContain('<li class="ms-2.5"><a href="/auth/signin"');
  expect(cart).toContain('href="/auth/signup"');
  expect(renderToStaticMarkup(<UserNavs />)).not.toContain("ms-2.5");
  state.user = { ...buyer, canAccessAdmin: false };
  expect(renderToStaticMarkup(<UserNavs isCartHeader />)).not.toContain("ms-2.5");
});
