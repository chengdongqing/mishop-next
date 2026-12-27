import Link from "next/link";
import { orderListReturnHref } from "@/modules/orders/query";
import type { Query } from "@/lib/query";
import { readFlashOrderInfo } from "@/modules/flash-sale/read";
import { getDatabase } from "@/infrastructure/database";
import { getShopT } from "@/i18n/shop/server";
import { UserPanelHeading } from "@/components/ui/user-layout";
import { getLocale } from "next-intl/server";
import { shopPrice } from "@/i18n/shop/messages";
import { findOrder, findOrderEvents } from "@/services/orders";
import { Order } from "@/types/order";
import clsx from "clsx";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { PropsWithChildren, ReactNode } from "react";
import ActionGroup from "../action-group";
import Safety from "../safety";
import AfterSales from "./after-sales";
import ExpressTimeline from "./express-timeline";
import ProgressBar from "./progress-bar";
import ProductList from "./product-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.orderDetail") };
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const t = await getShopT();
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) notFound();
  const [order, events] = await Promise.all([findOrder(id), findOrderEvents(id)]);
  const [flash, locale] = await Promise.all([
    readFlashOrderInfo(getDatabase(), order.id),
    getLocale(),
  ]);

  return (
    <>
      <UserPanelHeading title={t("shop.orderDetail")} extra={<Safety />} />
      <div className="mb-5">
        <Link
          href={orderListReturnHref(id, await searchParams)}
          className="text-primary underline underline-offset-4"
        >
          {t("shop.backToOrderList")}
        </Link>
      </div>
      <Header order={order} />
      {flash.map((promotion) => (
        <p key={promotion.skuId} className="my-3 flex flex-wrap items-center gap-2 text-primary">
          <span>{promotion.title}</span>
          <strong>{shopPrice(locale, promotion.price)}</strong>
          <del className="text-[var(--color-text-muted)]">
            {shopPrice(locale, promotion.ordinaryPrice)}
          </del>
          <span>×{promotion.quantity}</span>
        </p>
      ))}
      <StatusLabel order={order} />
      {!!events && <ProgressBar events={events} status={order.status} />}
      <ExpressTimeline order={order} events={events} />
      <ProductList products={order.items} locale={locale} />
      <AfterSales order={order} />
      <ShippingInfo order={order} />
      <PaymentInfo order={order} />
      <SummaryInfo order={order} />
    </>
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
      <span className={"me-1 font-bold"}>{label}：</span>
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
          <span className={"me-1 text-[30px] font-extralight"}>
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
