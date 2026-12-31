import { catalogSeo } from "@/modules/storefront/seo";
import { createProductUrl } from "@/lib/utils";
import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { parseLocale, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { hotProductParams, publicIntroductionByPath } from "@/modules/storefront/public-routes";
import { ProductProvider } from "@/contexts/product-context";
import ProductDetails from "./product-details";
import SigninTips from "./signin-tips";
import ToolBar from "@/components/ui/tool-bar";
import PurchaseIsland from "./purchase-island";
// Invalidate only after a committed relevant content mutation.
export const revalidate = false;
// Only popular products are generated at build; valid long-tail paths use on-demand ISR.
export const dynamicParams = true;
export async function generateStaticParams() {
  return hotProductParams();
}
type Props = { params: Promise<{ locale: string; id: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const intro = await publicIntroductionByPath(id, "tagged", locale);
  if (!intro) return {};
  const t = createShopT(locale),
    path = createProductUrl(intro) + "/buy";
  return {
    ...(await catalogSeo(
      "product:" + intro.id,
      t("shop.store"),
      intro.name,
      intro.description,
      t("shop.buyNow"),
    )),
    alternates: {
      canonical: `/${locale}${path}`,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, `/${l}${path}`])),
    },
  };
}
export default async function LocalizedBuyPage({ params }: Props) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const introduction = await publicIntroductionByPath(id, "tagged", locale);
  if (!introduction) notFound();
  const presentation = { ...introduction, skus: [] };
  return (
    <ProductProvider product={presentation}>
      <Suspense fallback={null}>
        <SigninTips />
      </Suspense>
      <section className="w-primary grid grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-5 pt-8">
        <PurchaseIsland introduction={presentation} />
      </section>
      <ProductDetails />
      <ToolBar onlyToTop />
    </ProductProvider>
  );
}
