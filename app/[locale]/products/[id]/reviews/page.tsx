import ProductFrame from "../_frame";
import { loadPublicProduct, publicProductMetadata, type Props } from "../_public";
import { hotProductParams } from "@/modules/storefront/public-routes";
import { countReviews } from "@/services/product-reviews";
import ReviewPageContent from "@/app/(shop)/products/[id]/reviews/review-page-content";
// A committed catalog/review mutation invalidates this route; no clock-based expiry.
export const revalidate = false;
export const dynamicParams = true;
export async function generateStaticParams() {
  return hotProductParams();
}
export function generateMetadata({ params }: Props) {
  return publicProductMetadata(params, "reviews");
}
export default async function Page({ params }: Props) {
  const { product, locale } = await loadPublicProduct(params);
  const counts = await countReviews(product.id);
  return (
    <ProductFrame product={product} locale={locale}>
      <ReviewPageContent productId={product.id} locale={locale} {...counts} />
    </ProductFrame>
  );
}
