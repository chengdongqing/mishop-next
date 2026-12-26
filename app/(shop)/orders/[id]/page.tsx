import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { getShopT } from "@/i18n/shop/server";
import UserLayout from "@/components/ui/user-layout";
import { getLocale } from "next-intl/server";
import { shopPrice } from "@/i18n/shop/messages";
import { createProductUrl } from "@/lib/utils";
import { findOrder, findOrderEvents } from "@/services/orders";
import { Order, OrderItem } from "@/types/order";
import clsx from "clsx";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { PropsWithChildren, ReactNode } from "react";
import ActionGroup from "../action-group";
import Safety from "../safety";
import AfterSales from "./after-sales";
import ExpressTimeline from "./express-timeline";
import ProgressBar from "./progress-bar";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.orderDetail") };
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getShopT();
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) notFound();
  const [order, events] = await Promise.all([findOrder(id), findOrderEvents(id)]);

  return (
    <UserLayout label={t("shop.orderDetail")} title={t("shop.orderDetail")} extra={<Safety />}>
      <Header order={order} />
      <StatusLabel order={order} />
      {!!events && <ProgressBar events={events} status={order.status} />}
      <ExpressTimeline order={order} events={events} />
      <ProductList products={order.items} />
      <AfterSales order={order} />
      <ShippingInfo order={order} />
      <PaymentInfo order={order} />
      <SummaryInfo order={order} />
    </UserLayout>
  );
}

async function Header({ order }: { order: Order }) {
  const t = await getShopT();
  return (
    <div className={"border-primary flex h-[58] items-center justify-between border-b-1"}>
      <div className={"text-lg"}>
        {t("shop.orderNumber")}
        {order.orderNumber}
      </div>
      <ActionGroup order={order} />
    </div>
  );
}

async function StatusLabel({ order }: { order: Order }) {
  const t = await getShopT();
  return (
    <div
      className={clsx(
        "my-[25] text-lg",
        !["pending_payment", "canceled"].includes(order.status)
          ? "text-[var(--color-success)]"
          : "text-[var(--color-text-secondary)]",
      )}
    >
      {t(`order.status.${order.status}`)}
    </div>
  );
}

async function ProductList({ products }: { products: OrderItem[] }) {
  const locale = await getLocale();
  return (
    <ul className={"mb-[25]"}>
      {products.map((product) => (
        <li key={product.id} className={"border-primary flex items-center border-b-1 pt-2.5"}>
          <Link
            href={createProductUrl({
              id: product.productId,
              slug: product.productSlug,
            })}
            target={"_blank"}
            className={"flex items-center"}
          >
            <ProductImage
              src={product.pictureUrl}
              alt={product.productName + " " + product.skuName}
              width={80}
              height={80}
              className={"me-5 size-[80px] shrink-0 object-contain"}
            />
            <span className={"hover:text-primary w-[350] duration-200"}>
              {product.productName} {product.skuName}
              {orderSkuAttributes(product.skuAttributes) && (
                <span className="block mt-1 text-xs text-[var(--color-text-muted)]">
                  {orderSkuAttributes(product.skuAttributes)}
                </span>
              )}
              {product.customization && (
                <div className="mt-1 text-xs text-neutral-600">
                  {product.customization.display.map((entry, index) => (
                    <p key={index}>
                      {entry.label}: {entry.value}
                    </p>
                  ))}
                </div>
              )}
            </span>
          </Link>
          <span>
            {shopPrice(locale, product.price)} x {product.quantity}
          </span>
        </li>
      ))}
    </ul>
  );
}

async function ShippingInfo({ order }: { order: Order }) {
  const t = await getShopT();
  return (
    <Section title={t("shop.shippingInfo")}>
      <KvItem label={<>{t("shop.recipient")}</>}>{order.recipientName}</KvItem>
      <KvItem label={t("shop.phone")}>{order.recipientPhone}</KvItem>
      <KvItem label={t("shop.shippingAddress")}>{order.recipientAddress}</KvItem>
    </Section>
  );
}

async function PaymentInfo({ order }: { order: Order }) {
  const t = await getShopT();
  if (!order.paymentMethod) {
    return null;
  }

  return (
    <Section title={t("shop.paymentInfo")}>
      <KvItem label={t("shop.paymentMethod")}>
        {t("shop.onlinePayment", { method: t(`order.payment.${order.paymentMethod}`) })}
      </KvItem>
    </Section>
  );
}

function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <section className={"border-primary mb-[30] border-b-1 pb-[30]"}>
      <h3 className={"mb-[15] text-lg"}>{title}</h3>
      <div className={"text-[var(--color-text-muted)]"}>{children}</div>
    </section>
  );
}

function KvItem({ label, children }: PropsWithChildren<{ label: ReactNode }>) {
  return (
    <div className={"leading-[2]"}>
      <span className={"mr-1 font-bold"}>{label}：</span>
      <span>{children}</span>
    </div>
  );
}

async function SummaryInfo({ order }: { order: Order }) {
  const t = await getShopT(),
    locale = await getLocale();
  return (
    <section className={"flex justify-end"}>
      <div className={"grid grid-cols-2 items-end gap-2 text-right"}>
        <SummaryItem label={t("shop.productsTotal")}>
          {shopPrice(locale, order.productsAmount)}
        </SummaryItem>
        <SummaryItem label={t("shop.discount")}>
          -{shopPrice(locale, order.discountAmount)}
        </SummaryItem>
        <SummaryItem label={t("shop.shippingFee")}>
          {shopPrice(locale, order.shippingFee)}
        </SummaryItem>
        <SummaryItem label={<span className={"leading-[35px]"}>{t("shop.paidAmountLabel")}</span>}>
          <span className={"mr-1 text-[30px] font-extralight"}>
            {shopPrice(locale, order.payableAmount)}
          </span>
        </SummaryItem>
      </div>
    </section>
  );
}

function SummaryItem({ label, children }: PropsWithChildren<{ label: ReactNode }>) {
  return (
    <>
      <span className={"text-[var(--color-text-muted)]"}>{label}：</span>
      <span className={"text-primary"}>{children}</span>
    </>
  );
}
