import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { parseLocale, localeDirection } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { findHeaderNavs } from "@/services/layout";
import { findHotProductNames } from "@/modules/products/read";
import { ClientUserInfoProvider } from "@/contexts/user-info-context";
import { CartProvider } from "@/contexts/cart-context";
import { HomeCommerceProvider } from "@/contexts/home-commerce-context";
import Header from "@/app/(shop)/header";
import Footer from "@/app/(shop)/footer";
import BehaviorTracker from "@/app/(shop)/behavior-tracker";
import VideosPage from "@/app/(shop)/videos/page";
export const revalidate = 300;
export default async function LocalizedVideos({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale);
  setRequestLocale(locale);
  const t = createShopT(locale);
  const [navs, hot] = await Promise.all([findHeaderNavs(locale), findHotProductNames()]);
  const ids = [...new Set(navs.flatMap((nav) => nav.children?.map((p) => p.id) ?? []))];
  const safe = navs.map((n) => ({
    ...n,
    children: n.children?.map((p) => ({ ...p, price: "", originalPrice: null })),
  }));
  return (
    <ClientUserInfoProvider>
      <CartProvider>
        <HomeCommerceProvider ids={ids}>
          <Suspense fallback={null}>
            <BehaviorTracker />
          </Suspense>
          <div className="storefront" lang={locale} dir={localeDirection(locale)}>
            <a href="#shop-main" className="skip-link">
              {t("shop.skip")}
            </a>
            <Header navsPromise={Promise.resolve(safe)} hotNamesPromise={Promise.resolve(hot)} />
            <main id="shop-main" tabIndex={-1}>
              <VideosPage />
            </main>
            <Footer />
          </div>
        </HomeCommerceProvider>
      </CartProvider>
    </ClientUserInfoProvider>
  );
}
