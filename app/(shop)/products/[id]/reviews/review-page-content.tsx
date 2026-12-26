import { Suspense } from "react";
import { createShopT } from "@/i18n/shop/messages";
import { getShopT } from "@/i18n/shop/server";
import type { Locale } from "@/types/common";
import ShopSkeleton from "@/components/ui/shop-skeleton";
import GoTopButton from "./go-top-button";
import Header from "./header";
import ReviewList from "./review-list";
import SatisfactionLevel from "./satisfaction-level";

interface Props {
  productId: number;
  totalCount: number;
  ratingsMap: Record<number, number>;
  positiveCount: number;
  positiveRate: number;
  locale?: Locale;
}

/** The public locale route and the previous dynamic URL share one review layout. */
export default async function ReviewPageContent({
  productId,
  totalCount,
  ratingsMap,
  positiveCount,
  positiveRate,
  locale,
}: Props) {
  const t = locale ? createShopT(locale) : await getShopT();
  return (
    <div className="bg-primary" data-review-total={totalCount}>
      <div className="mx-auto w-full max-w-[var(--width-primary)] @container py-8">
        {totalCount ? (
          <div className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-4 @max-[900px]:grid-cols-1">
            <section className="min-w-0 space-y-4">
              <Suspense
                fallback={
                  <div className="shop-panel space-y-3 p-6">
                    <h2 className="shop-heading font-semibold">{t("shop.whatPeopleThink")}</h2>
                    <p className="text-[var(--color-text-secondary)]">
                      {t("shop.all")}（{totalCount}）
                    </p>
                  </div>
                }
              >
                <Header all={totalCount} ratingsMap={ratingsMap} />
              </Suspense>
              <Suspense fallback={<ShopSkeleton variant="review-list" contentOnly />}>
                <ReviewList productId={productId} />
              </Suspense>
            </section>
            <aside className="sticky top-20 min-w-0 space-y-4 @max-[900px]:static">
              <SatisfactionLevel
                positiveCount={positiveCount}
                positiveRate={positiveRate}
                locale={locale}
              />
              <GoTopButton />
            </aside>
          </div>
        ) : (
          <div className="shop-panel flex min-h-52 items-center justify-center p-8 text-base text-[var(--color-text-secondary)]">
            {t("shop.noReviews")}
          </div>
        )}
      </div>
    </div>
  );
}
