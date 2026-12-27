import { Suspense, type PropsWithChildren } from "react";
import { localeDirection } from "@/i18n/locales";
import type { Locale } from "@/types/common";
import { createShopT } from "@/i18n/shop/messages";
import { findHeaderNavs } from "@/modules/storefront/content";
import { findHotProductNames } from "@/modules/products/read";
import { ClientUserInfoProvider } from "@/contexts/user-info-context";
import { CartProvider } from "@/contexts/cart-context";
import { HomeCommerceProvider } from "@/contexts/home-commerce-context";
import Header from "@/app/(shop)/header";
import Footer from "@/app/(shop)/footer";
import BehaviorTracker from "@/app/(shop)/behavior-tracker";

export default async function PublicShopFrame({
  children,
  locale,
  productIds = [],
  onDemand = false,
}: PropsWithChildren<{ locale: Locale; productIds?: number[]; onDemand?: boolean }>) {
  const t = createShopT(locale);
  const [navs, hot] = await Promise.all([
    findHeaderNavs(locale, onDemand ? "on-demand" : "timed"),
    onDemand ? Promise.resolve([]) : findHotProductNames(),
  ]);
  const ids = [
    ...new Set([
      ...productIds,
      ...navs.flatMap((nav) => nav.children?.map((product) => product.id) ?? []),
    ]),
  ];
  const safe = navs.map((nav) => ({
    ...nav,
    children: nav.children?.map((product) => ({ ...product, price: "", originalPrice: null })),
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
            <Header
              navsPromise={Promise.resolve(safe)}
              hotNamesPromise={Promise.resolve(hot)}
              refreshHotNames={onDemand}
            />
            <main id="shop-main" tabIndex={-1}>
              {children}
            </main>
            <Footer />
          </div>
        </HomeCommerceProvider>
      </CartProvider>
    </ClientUserInfoProvider>
  );
}
