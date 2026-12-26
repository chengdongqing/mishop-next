import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { parseLocale, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { hotProductParams, publicIntroductionByPath } from "@/modules/storefront/public-routes";
import { ProductProvider } from "@/contexts/product-context";
import Links from "@/app/(shop)/products/[id]/links";
import ProductDetails from "@/app/(shop)/products/[id]/buy/product-details";
import SigninTips from "@/app/(shop)/products/[id]/buy/signin-tips";
import ToolBar from "@/components/ui/tool-bar";
import PublicShopFrame from "../../../_components/public-shop-frame";
import PurchaseIsland from "./purchase-island";
export const revalidate = 300;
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
  const intro = await publicIntroductionByPath(id);
  if (!intro) return {};
  const t = createShopT(locale),
    ref = intro.slug ?? String(intro.id);
  return {
    title: `${intro.name} · ${t("shop.buyNow")} · ${t("shop.store")}`,
    description: intro.description ?? intro.name,
    alternates: {
      canonical: `/${locale}/products/${ref}/buy`,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, `/${l}/products/${ref}/buy`])),
    },
  };
}
export default async function LocalizedBuyPage({ params }: Props) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const introduction = await publicIntroductionByPath(id);
  if (!introduction) notFound();
  const presentation = { ...introduction, skus: [] };
  return (
    <PublicShopFrame locale={locale}>
      <ProductProvider product={presentation}>
        <div
          data-shop-product-header
          className="sticky top-0 z-10 border-y border-[var(--color-border)] bg-[var(--color-bg)] shadow-[var(--shop-surface-shadow)]"
        >
          <div className="w-primary flex min-h-[65px] flex-wrap items-center justify-between gap-3 py-3">
            <h2 className="min-w-0 font-semibold text-[var(--color-text-primary)] text-lg">
              {introduction.name}
            </h2>
            <Links product={presentation} />
          </div>
        </div>
        <Suspense fallback={null}>
          <SigninTips />
        </Suspense>
        <section className="w-primary grid gap-5 grid-cols-2 pt-8">
          <PurchaseIsland introduction={presentation} />
        </section>
        <ProductDetails />
        <ToolBar onlyToTop />
      </ProductProvider>
    </PublicShopFrame>
  );
}
