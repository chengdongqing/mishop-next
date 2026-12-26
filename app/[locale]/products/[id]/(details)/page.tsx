import ProductFrame from "../_frame";
import { loadPublicProduct, publicProductMetadata, type Props } from "../_public";
import { registeredProductParams } from "@/modules/storefront/public-routes";
import Template from "@/app/(shop)/products/[id]/(details)/xiaomi-13-ultra";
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
  return (
    <ProductFrame product={product} locale={locale}>
      <Template />
    </ProductFrame>
  );
}
