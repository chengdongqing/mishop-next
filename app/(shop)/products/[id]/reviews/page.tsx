import { getShopT } from "@/i18n/shop/server";
import { countReviews } from "@/services/product-reviews";
import { findProductDetails } from "@/modules/products/read";
import { Metadata } from "next";
import { Suspense } from "react";
import GoTopButton from "./go-top-button";
import Header from "./header";
import ReviewList from "./review-list";
import SatisfactionLevel from "./satisfaction-level";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await findProductDetails(id);
  const name = product?.name ?? "";
  const t = await getShopT();

  return {
    title: `${name} · ${t("shop.userReviews")} · ${t("shop.store")}`,
    description: `${name} · ${t("shop.userReviews")}`,
    keywords: [name, t("shop.userReviews"), t("shop.store")],
  };
}

export const dynamic = "force-dynamic";

export default async function ProductReviewsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const productId = Number(id);
  const { totalCount, ratingsMap, positiveRate, positiveCount } = await countReviews(productId);

  const t = await getShopT();
  return (
    <div className={"bg-primary"}>
      <div className={"w-primary py-[30]"}>
        {totalCount ? (
          <Suspense>
            <Header all={totalCount} ratingsMap={ratingsMap} />
            <div className={"relative mt-3.5 flex w-full gap-x-3.5"}>
              <div className={"min-h-[200] w-[792]"}>
                <ReviewList />
              </div>
              <div className={"h-full flex-1"}>
                <SatisfactionLevel positiveCount={positiveCount} positiveRate={positiveRate} />
                <GoTopButton />
              </div>
            </div>
          </Suspense>
        ) : (
          <div className={"w-full bg-[var(--color-bg)] py-[50] text-center text-xl"}>
            {t("shop.noReviews")}
          </div>
        )}
      </div>
    </div>
  );
}
