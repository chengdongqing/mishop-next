import { getLocale } from "next-intl/server";
import { shopPrice } from "@/i18n/shop/messages";
import { formatQuantity } from "@/i18n/admin/quantity";
import { getShopT } from "@/i18n/shop/server";
import { ButtonLink } from "@/components/ui/button";
import { Empty, UserPanelHeading } from "@/components/ui/user-layout";

import { findPendingReviewOrders } from "@/services/order-reviews";
import { Metadata } from "next";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.reviewOrders") };
}

type ReviewOrder = Awaited<ReturnType<typeof findPendingReviewOrders>>[number];

export default async function OrderReviewsPage() {
  const t = await getShopT();
  const orders = await findPendingReviewOrders();

  return (
    <>
      <UserPanelHeading title={t("shop.reviewOrders")} />
      {orders.length ? (
        <ul>
          {orders.map((order) => (
            <OrderItem key={order.id} order={order} />
          ))}
        </ul>
      ) : (
        <Empty>{t("shop.noData")}</Empty>
      )}
    </>
  );
}

async function OrderItem({ order }: { order: ReviewOrder }) {
  const t = await getShopT(),
    locale = await getLocale();
  return (
    <li
      id={`review-${order.id}`}
      className={"shop-card mb-4 scroll-mt-4 overflow-hidden text-[var(--color-text-muted)]"}
    >
      <div
        className={
          "border-primary flex min-h-[60px] flex-wrap items-center justify-between gap-2 border-b bg-[var(--shop-surface-soft)] px-5 py-3 sm:px-6"
        }
      >
        <div>
          <span>
            {t("shop.createdTime")}
            {new Intl.DateTimeFormat(locale, {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Shanghai",
            }).format(new Date(order.createdAt))}
          </span>
          <span className={"ms-4"}>
            {t("shop.orderNumber")}
            {order.orderNumber}
          </span>
        </div>
        <div>
          {t("shop.paidAmount")}
          <span className="text-xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {shopPrice(locale, order.payableAmount)}
          </span>
        </div>
      </div>

      <div className={"flex items-center p-[20px_30px]"}>
        <div className={"flex flex-1 items-center"}>
          <div className={"flex flex-wrap gap-2"}>
            {order.items.map((item) => (
              <ProductImage
                key={item.id}
                src={item.pictureUrl}
                alt={item.productName + " " + item.skuName}
                width={80}
                height={80}
                className={"size-[80px] shrink-0 object-contain"}
              />
            ))}
          </div>
          <span className={"ms-5 whitespace-nowrap"}>
            {formatQuantity(locale, order.items.length, "item")}
          </span>
        </div>
        <div className={"ms-[40px] flex flex-col items-center gap-2"}>
          <Link
            href={`/orders/${order.id}`}
            className={
              "text-[var(--color-text-secondary)] duration-200 hover:text-[var(--color-text-muted)]"
            }
          >
            {t("shop.orderDetail")}
          </Link>
          <ButtonLink href={`/orders/reviews/${order.id}`} scroll={false} size={"small"}>
            {t("shop.reviewNow")}
          </ButtonLink>
        </div>
      </div>
    </li>
  );
}
