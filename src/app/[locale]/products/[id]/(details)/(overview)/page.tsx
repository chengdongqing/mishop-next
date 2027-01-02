import PhoneStudy from "@/components/graphics/phone-study";
import { createProductUrl } from "@/lib/utils";
import DynamicProductShadow from "../dynamic-product-shadow";
import { loadPublicProduct, publicProductMetadata, type Props } from "../../_public";
import { registeredProductParams } from "@/modules/storefront/public-routes";
import { dynamicTemplateId } from "@/modules/products/presentation";
import { readPublicDynamicStory } from "@/modules/admin/dynamic-page/public-story";
import { redirect } from "next/navigation";
// A committed catalog/review mutation invalidates this route; no clock-based expiry.
export const revalidate = false;
export const dynamicParams = true;
export async function generateStaticParams() {
  return registeredProductParams();
}
export function generateMetadata({ params }: Props) {
  return publicProductMetadata(params, "overview");
}
export default async function Page({ params }: Props) {
  const { product, locale } = await loadPublicProduct(params, true);
  const id =
    product.dynamicTabs?.find((tab) => tab.slug === "overview")?.pageId ??
    dynamicTemplateId(product.detailTemplate);
  if (id) {
    const story = await readPublicDynamicStory(id);
    if (!story) redirect("/" + locale + createProductUrl(product) + "/buy");
    return (
      <>
        <DynamicProductShadow key={story.version} story={story} />
        {product.slug === "xiaomi-15-ultra" && <PhoneStudy locale={locale} />}
      </>
    );
  }
  redirect("/" + locale + createProductUrl(product) + "/buy");
}
