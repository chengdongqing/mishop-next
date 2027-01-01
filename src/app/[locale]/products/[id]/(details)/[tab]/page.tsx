import { registeredTabParams } from "@/modules/storefront/public-routes";
import { catalogSeo } from "@/modules/storefront/seo";
import { createShopT } from "@/i18n/shop/messages";
import { createProductUrl } from "@/lib/utils";
import { supportedLocales } from "@/i18n/locales";
import DynamicProductShadow from "../dynamic-product-shadow";
import { notFound } from "next/navigation";
import { loadPublicProduct } from "../../_public";
import { validDynamicTabSlug } from "@/modules/products/dynamic-tabs";
import { readPublicDynamicStory } from "@/modules/admin/dynamic-page/public-story";
export const revalidate = false;
export const dynamicParams = true;
export function generateStaticParams() {
  return registeredTabParams();
}
type Props = { params: Promise<{ locale: string; id: string; tab: string }> };
async function selected({ params }: Props) {
  const { tab: slug } = await params;
  if (!validDynamicTabSlug(slug) || ["overview", "specs"].includes(slug)) notFound();
  const { product, locale } = await loadPublicProduct(params, true);
  const tab = product.dynamicTabs?.find((t) => t.slug === slug);
  if (!tab) notFound();
  return { product, tab, locale };
}
export async function generateMetadata(props: Props) {
  const { product, tab, locale } = await selected(props);
  const path = createProductUrl(product) + "/" + encodeURIComponent(tab.slug);
  return {
    ...(await catalogSeo(
      "product:" + product.id,
      createShopT(locale)("shop.store"),
      product.name,
      product.description,
      tab.label,
    )),
    alternates: {
      canonical: "/" + locale + path,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, "/" + l + path])),
    },
  };
}
export default async function Page(props: Props) {
  const { tab } = await selected(props);
  const story = await readPublicDynamicStory(tab.pageId);
  if (!story) notFound();
  return <DynamicProductShadow key={story.version} story={story} />;
}
