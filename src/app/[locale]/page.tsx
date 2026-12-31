import { readSeo } from "@/modules/storefront/seo";
import { homeSeo } from "@/modules/storefront/seo-model";
import Image from "next/image";
import { PublicLink } from "@/contexts/public-route-locale";
import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { parseLocale, localeDirection, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { ClientUserInfoProvider } from "@/contexts/user-info-context";
import { CartProvider } from "@/contexts/cart-context";
import Header from "@/app/(shop)/header";
import Footer from "@/app/(shop)/footer";
import BehaviorTracker from "@/app/(shop)/behavior-tracker";
import HomeContent from "@/app/(shop)/(home)/home-content";
import { HomeCommerceProvider } from "@/contexts/home-commerce-context";
import HomeContentRealtime from "./_components/home-content-realtime";
import {
  findBannersByType,
  findBricks,
  findHeaderNavs,
  findHeroCategories,
} from "@/modules/storefront/content";
import { BannerType } from "@/enums/banner";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
// Invalidate only after a committed relevant content mutation.
export const revalidate = false;
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale);
  setRequestLocale(locale);
  const t = createShopT(locale);
  return {
    ...homeSeo(await readSeo(), t("shop.store")),
    alternates: {
      canonical: "/" + locale,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, "/" + l])),
    },
  };
}
export default async function LocalizedHome({ params }: { params: Promise<{ locale: string }> }) {
  const locale = parseLocale((await params).locale);
  setRequestLocale(locale);
  const t = createShopT(locale);
  const [navs, bricks, heroCategories, heroBanners, topBanners] = await Promise.all([
    findHeaderNavs(locale),
    findBricks(locale),
    findHeroCategories(locale),
    findBannersByType(BannerType.HOME_HERO),
    findBannersByType(BannerType.HOME_TOP, 1),
  ]);
  const ids = [
    ...new Set([
      ...navs.flatMap((n) => n.children?.map((p) => p.id) ?? []),
      ...bricks.flatMap((b) => b.children.flatMap((t) => t.children.map((p) => p.id))),
      ...heroCategories.flatMap((c) =>
        c.children
          .filter((i) => i.type === LayoutHeroCategoryItemType.PRODUCT)
          .map((i) => i.associatedId),
      ),
    ]),
  ];
  const strip = <T extends { price: string; originalPrice?: string | null }>(p: T) => ({
    ...p,
    price: "",
    originalPrice: null,
  });
  const navsPromise = Promise.resolve(
    navs.map((n) => ({ ...n, children: n.children?.map(strip) })),
  );
  const staticBricks = bricks.map((b) => ({
    ...b,
    children: b.children.map((t) => ({
      ...t,
      children: t.children.map((p) => ({ ...strip(p), availability: "unconfigured" as const })),
    })),
  }));
  const hotNamesPromise = Promise.resolve<string[]>([]);
  return (
    <ClientUserInfoProvider>
      <CartProvider>
        <HomeCommerceProvider ids={ids}>
          <HomeContentRealtime />
          <Suspense fallback={null}>
            <BehaviorTracker />
          </Suspense>
          <div className="storefront" lang={locale} dir={localeDirection(locale)}>
            <a href="#shop-main" className="skip-link">
              {t("shop.skip")}
            </a>
            {topBanners[0] && (
              <PublicLink
                href={topBanners[0].href}
                target={topBanners[0].target}
                className="block w-full"
                data-shop-top-banner
              >
                <Image
                  unoptimized
                  src={topBanners[0].src}
                  alt={t("shopHome.homeTitle")}
                  width={1920}
                  height={120}
                  className="block h-auto w-full"
                />
              </PublicLink>
            )}
            <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} refreshHotNames />
            <main id="shop-main" tabIndex={-1}>
              <HomeContent
                hero={{ categories: heroCategories, banners: heroBanners }}
                bricks={staticBricks}
              />
            </main>
            <Footer />
          </div>
        </HomeCommerceProvider>
      </CartProvider>
    </ClientUserInfoProvider>
  );
}
