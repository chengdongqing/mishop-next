import { getShopT } from "@/i18n/shop/server";
import { countReviews } from "@/services/product-reviews";
import { findProductDetails } from "@/modules/products/read";
import { Metadata } from "next";
import ReviewPageContent from "./review-page-content";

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
  const counts = await countReviews(productId);
  return <ReviewPageContent productId={productId} {...counts} />;
}
