import { parseLocale, supportedLocales } from "@/i18n/locales";
import type { Locale } from "@/types/common";
import { validDynamicTabSlug } from "@/modules/products/dynamic-tab-route";
export const SHOP_LOCALE_HEADER = "x-mishop-shop-locale";
export function localePath(pathname: string): Locale | undefined {
  const first = pathname.split("/")[1];
  return supportedLocales.includes(first as Locale) ? parseLocale(first) : undefined;
}
export function isLocalizedAuthPath(pathname: string) {
  return /^\/auth\/(?:signin(?:\/(?:email|phone))?|signup|reset-password)$/.test(pathname);
}
export function isStaticCatalogPath(pathname: string) {
  if (pathname === "/videos") return true;
  const match = /^\/products\/[A-Za-z0-9_-]{1,100}(?:\/([^/]+))?$/.exec(pathname);
  if (!match) return false;
  const tab = match[1];
  return !tab || tab === "buy" || tab === "reviews" || validDynamicTabSlug(tab);
}
export function isPublicShopPath(pathname: string) {
  return (
    pathname === "/" ||
    /^\/(?:products|search|videos|legal|category|flash-sale)(?:\/|$)/.test(pathname)
  );
}
export function localizedPublicHref(href: string, locale: Locale) {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return href;
  if (localePath(href.split(/[?#]/)[0])) return href;
  const [pathname, query] = href.split("?");
  if (pathname === "/search" && query) {
    const params = new URLSearchParams(query);
    const id = params.get("subCategoryId") || params.get("categoryId");
    if (
      id &&
      /^\d+$/.test(id) &&
      [...params.keys()].every((key) => key === "categoryId" || key === "subCategoryId")
    )
      return "/" + locale + "/category/" + id;
  }
  return isPublicShopPath(href.split(/[?#]/)[0]) || isLocalizedAuthPath(href.split(/[?#]/)[0])
    ? "/" + locale + (href === "/" ? "" : href)
    : href;
}
