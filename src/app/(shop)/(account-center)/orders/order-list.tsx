import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { useShopT, useShopFormats } from "@/i18n/shop/client";
import Space from "@/components/ui/space";
import { OrderStatus } from "@/enums/order";
import { createProductUrl } from "@/lib/utils";
import type { Order, OrderItem } from "@/types/order";
import clsx from "clsx";
import { useLocale } from "next-intl";
import ProductImage from "@/components/ui/product-image";
import { formatCustomizationDisplay } from "@/components/ui/customization-summary";
import Link from "next/link";
import { orderDetailHref } from "@/modules/orders/query";
import ActionGroup from "./action-group";

export default function OrderList({ orders }: { orders: Order[] }) {
  return (
    <ul>
      {orders.map((order) => (
        <OrderItem key={order.id} order={order} detailHref={orderDetailHref(order.id)} />
      ))}
    </ul>
  );
}

function OrderItem({ order, detailHref }: { order: Order; detailHref: string }) {
  return (
    <li id={`order-${order.id}`} className="shop-card mb-4 scroll-mt-4 overflow-hidden">
      <Header order={order} detailHref={detailHref} />
      <div className={"flex flex-wrap items-start justify-between gap-5 p-5 sm:px-6"}>
        <ProductList products={order.items} />
        <ActionGroup order={order} direction="vertical" detailHref={detailHref} />
      </div>
    </li>
  );
}

function Header({ order, detailHref }: { order: Order; detailHref: string }) {
  const t = useShopT(),
    locale = useLocale();
  const { price } = useShopFormats();
  return (
    <div className={"border-primary border-b bg-[var(--shop-surface-soft)] px-5 py-4 sm:px-6"}>
      <div
        className={clsx(
          "mb-2 text-base font-semibold",
          [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELED].includes(order.status)
            ? "text-[var(--color-text-secondary)]"
            : "text-[var(--color-success)]",
        )}
      >
        {t(`order.status.${order.status}`)}
      </div>
      <div
        className={
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs leading-normal text-[var(--color-text-muted)]"
        }
      >
        <Space
          wrap
          size={10}
          className="min-w-0"
          split={<span className="border-primary h-3 border-e" />}
        >
          <span>
            {new Intl.DateTimeFormat(locale, {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Shanghai",
            }).format(new Date(order.createdAt))}
          </span>
          <span>{order.recipientName}</span>
          <span>
            {t("shop.orderNumber")}
            <Link
              href={detailHref}
              scroll={false}
              className={"hover:text-primary cursor-pointer duration-200"}
            >
              {order.orderNumber}
            </Link>
          </span>
          {!!order.paymentMethod && <span>{t(`order.payment.${order.paymentMethod}`)}</span>}
        </Space>
        <div className="flex shrink-0 items-baseline gap-2 whitespace-nowrap">
          {t("shop.paidAmount")}
          <span className={"text-xl font-semibold tabular-nums text-[var(--color-text-primary)]"}>
            {price(order.payableAmount)}
          </span>
        </div>
      </div>
    </div>
  );
}

function ProductList({ products }: { products: OrderItem[] }) {
  const { price } = useShopFormats();
  const locale = useLocale();
  return (
    <div className="min-w-0 flex-1">
      {products.map((item) => {
        const productUrl = createProductUrl({
          id: item.productId,
          slug: item.productSlug,
        });

        return (
          <div key={item.id} className={"my-2 flex items-center gap-x-4"}>
            <Link href={productUrl} className="shrink-0">
              <ProductImage
                alt={item.productName + " " + item.skuName}
                src={item.pictureUrl}
                width={80}
                height={80}
                className={"size-[80px] shrink-0 rounded-md object-contain"}
              />
            </Link>
            <div className="min-w-0">
              <Link href={productUrl} className={"hover:text-primary cursor-pointer duration-200"}>
                {item.productName} {item.skuName}
              </Link>
              {orderSkuAttributes(item.skuAttributes) && (
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {orderSkuAttributes(item.skuAttributes)}
                </p>
              )}
              {item.customization && (
                <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {formatCustomizationDisplay(item.customization.display, locale).map(
                    (entry, index) => (
                      <p key={index}>
                        {entry.label}: {entry.value}
                      </p>
                    ),
                  )}
                </div>
              )}
              <div>
                {price(item.price)} x {item.quantity}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
