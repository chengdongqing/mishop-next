import { readSeo } from "@/modules/storefront/seo";
import DynamicRootDocument, {
  rootMetadata,
  rootViewport,
} from "@/components/layout/dynamic-root-document";
import { getLocale } from "next-intl/server";
import { parseLocale, localeDirection } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { connection } from "next/server";
import { CartProvider } from "@/contexts/cart-context";
import { UserInfoProvider } from "@/contexts/user-info-context";
import { getUserInfo } from "@/services/users";
import { findHeaderNavs } from "@/modules/storefront/content";
import { findHotProductNames } from "@/modules/products/read";
import { PropsWithChildren } from "react";
import Footer from "./footer";
import Header from "./header";
import BehaviorTracker from "./behavior-tracker";

async function ShopLayout({ children }: PropsWithChildren) {
  await connection();
  const locale = parseLocale(await getLocale()),
    t = createShopT(locale);
  const navsPromise = findHeaderNavs(locale);
  const hotNamesPromise = findHotProductNames(undefined, locale);

  return (
    <UserInfoProvider userInfo={await getUserInfo()}>
      <CartProvider>
        <BehaviorTracker />
        <div className="storefront" lang={locale} dir={localeDirection(locale)}>
          <a href="#shop-main" className="skip-link">
            {t("shop.skip")}
          </a>
          <Header navsPromise={navsPromise} hotNamesPromise={hotNamesPromise} refreshHotNames />
          <main id="shop-main" tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </div>
      </CartProvider>
    </UserInfoProvider>
  );
}

export async function generateMetadata() {
  const settings = await readSeo();
  return {
    ...rootMetadata,
    title: settings.siteTitle || rootMetadata.title,
    description: settings.metaDescription || rootMetadata.description,
    applicationName: settings.siteTitle || undefined,
  };
}
export const viewport = rootViewport;
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <DynamicRootDocument storefront>
      <ShopLayout>{children}</ShopLayout>
    </DynamicRootDocument>
  );
}
