import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { parseLocale, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { localizeDefaultLayoutName } from "@/i18n/shop/default-layout";
import { categoryRoute, rootCategoryParams } from "@/modules/storefront/public-routes";
import { findSearchFacets, searchProducts } from "@/modules/products/read";
import PublicShopFrame from "../../_components/public-shop-frame";
import CategoryControls from "./category-controls";
export const revalidate = 300;
export const dynamicParams = true;
export async function generateStaticParams() {
  return rootCategoryParams();
}
type Props = { params: Promise<{ locale: string; id: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  if (!/^\d+$/.test(id)) notFound();
  const category = await categoryRoute(Number(id));
  if (!category) notFound();
  const name = localizeDefaultLayoutName(
    "category",
    category.selected.id,
    category.selected.name,
    locale,
  );
  return {
    title: name + " · " + createShopT(locale)("shop.store"),
    alternates: {
      canonical: `/${locale}/category/${id}`,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, `/${l}/category/${id}`])),
    },
  };
}
export default async function CategoryPage({ params }: Props) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  if (!/^\d+$/.test(id)) notFound();
  const category = await categoryRoute(Number(id));
  if (!category) notFound();
  const request = { categoryId: category.selected.id, page: 1, size: 20 };
  const [result, facets] = await Promise.all([
    searchProducts(request),
    findSearchFacets(request, category.rootId),
  ]);
  const safe = result.data.map((product) => ({
    ...product,
    price: "",
    originalPrice: null,
    availability: "unconfigured" as const,
  }));
  const name = localizeDefaultLayoutName(
    "category",
    category.selected.id,
    category.selected.name,
    locale,
  );
  return (
    <PublicShopFrame locale={locale} productIds={safe.map((p) => p.id)}>
      <h1 className="w-primary shop-heading my-4">{name}</h1>
      <CategoryControls
        id={category.selected.id}
        rootId={category.rootId}
        facets={facets}
        products={safe}
        total={result.total}
        size={result.size}
      />
    </PublicShopFrame>
  );
}
