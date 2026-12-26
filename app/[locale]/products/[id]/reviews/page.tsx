import { Suspense } from "react";
import ProductFrame from "../_frame";
import { loadPublicProduct, publicProductMetadata, type Props } from "../_public";
import { hotProductParams } from "@/modules/storefront/public-routes";
import { countReviews } from "@/services/product-reviews";
import { createShopT } from "@/i18n/shop/messages";
import Header from "@/app/(shop)/products/[id]/reviews/header";
import ReviewList from "@/app/(shop)/products/[id]/reviews/review-list";
import SatisfactionLevel from "@/app/(shop)/products/[id]/reviews/satisfaction-level";
import GoTopButton from "@/app/(shop)/products/[id]/reviews/go-top-button";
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
  const { totalCount, ratingsMap, positiveCount, positiveRate } = await countReviews(product.id);
  const t = createShopT(locale);
  return (
    <ProductFrame product={product} locale={locale}>
      <div className="bg-primary" data-review-total={totalCount}>
        <div className="w-primary py-[30px]">
          {totalCount ? (
            <>
              <Suspense
                fallback={
                  <div className="bg-[var(--color-bg)] p-[40px]">
                    <h2>{t("shop.whatPeopleThink")}</h2>
                    <p>
                      {t("shop.all")}（{totalCount}）
                    </p>
                  </div>
                }
              >
                <Header all={totalCount} ratingsMap={ratingsMap} />
              </Suspense>
              <div className="relative mt-3.5 flex w-full gap-x-3.5">
                <div className="min-h-[200px] w-[792px]">
                  <Suspense>
                    <ReviewList productId={product.id} />
                  </Suspense>
                </div>
                <div className="h-full flex-1">
                  <SatisfactionLevel positiveCount={positiveCount} positiveRate={positiveRate} />
                  <GoTopButton />
                </div>
              </div>
            </>
          ) : (
            <div className="w-full bg-[var(--color-bg)] py-[50px] text-center text-xl">
              {t("shop.noReviews")}
            </div>
          )}
        </div>
      </div>
    </ProductFrame>
  );
}
