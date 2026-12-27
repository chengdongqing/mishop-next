import { getShopT } from "@/i18n/shop/server";
import { DetailReturnLink } from "@/components/ui/list-detail-flow";
import { UserPanelHeading } from "@/components/ui/user-layout";
import { findOrderReview } from "@/services/order-reviews";
import { Metadata } from "next";
import OrderReviewForm from "./order-review-form";
import ProductReviewForm from "./product-review-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.reviewService") };
}

export default async function OrderReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getShopT();
  const id = Number((await params).id);
  const { orderReview, items } = await findOrderReview(id);

  return (
    <>
      <UserPanelHeading
        title={
          <span
            style={{
              fontSize: 34,
              fontWeight: "bold",
              margin: "28px 0",
            }}
          >
            {t("shop.reviewService")}
          </span>
        }
      />
      <div className="mb-5">
        <DetailReturnLink
          href="/orders/reviews"
          className="text-primary underline underline-offset-4"
        >
          {t("shop.reviews")}
        </DetailReturnLink>
      </div>
      <OrderReviewForm id={id} orderReview={orderReview} />

      {items.map((item) => (
        <ProductReviewForm key={item.id} orderId={id} item={item} />
      ))}
    </>
  );
}
