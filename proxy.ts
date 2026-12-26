import { auth } from "@/auth";
import { NextRequest, NextResponse } from "next/server";
import { parseLocalePreference, resolveLocale } from "@/i18n/locales";
import {
  localePath,
  isPublicShopPath,
  isLocalizedAuthPath,
  SHOP_LOCALE_HEADER,
} from "@/modules/storefront/locale-path";
const protectedRoute = auth((req) => {
  if (!req.auth?.user?.id) {
    const url = new URL("/auth/signin", req.nextUrl.origin);
    url.searchParams.set("callback", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
});
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/" || (isLocalizedAuthPath(path) && ["GET", "HEAD"].includes(req.method))) {
    const locale = resolveLocale(
      parseLocalePreference(req.cookies.get("locale")?.value),
      req.headers.get("accept-language"),
    );
    const url = req.nextUrl.clone();
    url.pathname =
      "/" + locale + (path === "/" ? "" : path.replace(/\/signin\/phone$/, "/signin/email"));
    const res = NextResponse.redirect(url);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const locale = localePath(path);
  if (locale) {
    const remaining = path.slice(locale.length + 1) || "/";
    if (remaining === "/auth/signin/phone") {
      const url = req.nextUrl.clone();
      url.pathname = "/" + locale + "/auth/signin/email";
      return NextResponse.redirect(url);
    }
    if (/^\/category\/\d+$/.test(remaining) && req.nextUrl.search) {
      const url = req.nextUrl.clone();
      url.pathname = "/" + locale + "/search";
      url.searchParams.set("categoryId", remaining.split("/")[2]);
      url.searchParams.delete("subCategoryId");
      return NextResponse.redirect(url);
    }
    if (
      remaining === "/" ||
      isLocalizedAuthPath(remaining) ||
      remaining === "/videos" ||
      /^\/products\/[A-Za-z0-9_-]{1,100}(?:\/(?:buy|specs|reviews))?$/.test(remaining) ||
      /^\/category\/\d+$/.test(remaining) ||
      /^\/legal\/(terms|privacy|help)$/.test(remaining) ||
      !isPublicShopPath(remaining)
    )
      return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = remaining;
    const headers = new Headers(req.headers);
    headers.set(SHOP_LOCALE_HEADER, locale);
    return NextResponse.rewrite(url, { request: { headers } });
  }
  if (isPublicShopPath(path) || path.startsWith("/auth/")) {
    const headers = new Headers(req.headers);
    headers.delete(SHOP_LOCALE_HEADER);
    return NextResponse.next({ request: { headers } });
  }
  return protectedRoute(req, { params: Promise.resolve({}) });
}
export const config = {
  matcher: [
    "/",
    "/zh-CN/:path*",
    "/zh-TW/:path*",
    "/en/:path*",
    "/ar/:path*",
    "/products/:path*",
    "/flash-sale/:path*",
    "/search",
    "/videos",
    "/legal/:path*",
    "/auth/:path*",
    "/cart/checkout/:path*",
    "/account/:path*",
    "/orders/:path*",
    "/user/:path*",
    "/admin/:path*",
  ],
};
