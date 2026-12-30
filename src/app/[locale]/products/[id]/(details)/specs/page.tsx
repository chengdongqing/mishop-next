import { createProductUrl } from "@/lib/utils";
import DynamicProductShadow from "../dynamic-product-shadow";
import { loadPublicProduct, publicProductMetadata, type Props } from "../../_public";
import { registeredProductParams } from "@/modules/storefront/public-routes";
import { readPublicDynamicStory } from "@/modules/admin/dynamic-page/public-story";
import { redirect } from "next/navigation";
// A committed catalog/review mutation invalidates this route; no clock-based expiry.
export const revalidate = false;
export const dynamicParams = true;
export async function generateStaticParams() {
  return registeredProductParams();
}
export function generateMetadata({ params }: Props) {
  return publicProductMetadata(params, "specs");
}
export default async function Page({ params }: Props) {
  const { product, locale } = await loadPublicProduct(params, true);
  const tab = product.dynamicTabs?.find((t) => t.slug === "specs");
  if (tab) {
    const story = await readPublicDynamicStory(tab.pageId);
    if (story) return <DynamicProductShadow key={story.version} story={story} />;
  }
  redirect("/" + locale + createProductUrl(product));
}
