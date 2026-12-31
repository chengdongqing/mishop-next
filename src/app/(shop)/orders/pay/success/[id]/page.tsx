import { siteTitle } from "@/modules/storefront/seo";
import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { getLocale } from "next-intl/server";
import { shopPrice } from "@/i18n/shop/messages";
import { getShopT } from "@/i18n/shop/server";
import { ButtonLink } from "@/components/ui/button";
import RecommendProducts from "@/components/ui/recommend-products";
import { OrderStatus } from "@/enums/order";
import { findOrder } from "@/services/orders";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { paymentSchemaPresent, paymentStatusForOwner } from "@/modules/payments/repository";
import { localPaymentSimulationEnabled } from "@/modules/payments/simulation";
import { Order } from "@/types/order";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Metadata } from "next";
import Image from "next/image";

import { redirect } from "next/navigation";
import { Fragment, PropsWithChildren } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.paymentSuccessTitle") + " · " + (await siteTitle(t("shop.store"))) };
}

export default async function PaySuccessPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getShopT();
  const { id } = await params;
  const order = await findOrder(Number(id));

  if (!(await paymentSchemaPresent(getDatabase()))) redirect("/orders/" + order.id);
  const userId = await currentUserId();
  if (!userId) redirect("/orders");
  const verified = await paymentStatusForOwner(getDatabase(), userId, order.id);
  const simulated = verified.attempt?.state === "simulated" && localPaymentSimulationEnabled();
  if (
    (verified.attempt?.state !== "paid" && !simulated) ||
    !verified.order.paymentTime ||
    order.status !== OrderStatus.PENDING_PACKING
  ) {
    redirect("/orders");
  }

  return (
    <div className={"bg-primary"}>
      <div className={"w-primary py-[38]"}>
        <SuccessContent order={order} simulated={simulated} />
        <RecommendProducts
          title={t("shop.recommend")}
          contextProductIds={order.items.map((item) => item.productId)}
        />
      </div>
    </div>
  );
}

function SuccessContent({ order, simulated }: { order: Order; simulated: boolean }) {
  return (
    <div className={"mb-10 grid gap-4 md:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.2fr)]"}>
      <SuccessPanel order={order} simulated={simulated} />
      <DetailsPanel order={order} />
    </div>
  );
}

async function SuccessPanel({ order, simulated }: { order: Order; simulated: boolean }) {
  const t = await getShopT(),
    locale = await getLocale();
  return (
    <div
      className={
        "shop-panel flex flex-col items-center justify-center gap-3 p-6 text-center sm:p-9"
      }
    >
      <CheckCircleIcon aria-hidden="true" className="size-16 text-[var(--color-success)]" />
      <h1 className="shop-heading text-[var(--color-success)]">
        {t(simulated ? "shop.paymentSimulatedTitle" : "shop.paymentSuccessTitle")}
      </h1>
      <div className={"my-2 font-semibold tabular-nums text-[var(--color-text-primary)]"}>
        <span className={"text-2xl"}>{shopPrice(locale, order.payableAmount)}</span>
      </div>
      <ButtonLink href={`/orders/${order.id}`} className={"mx-auto mb-2"}>
        {t("shop.viewOrderDetails")}
      </ButtonLink>
      {simulated ? (
        <p className="shop-soft-panel px-3 py-2 text-sm text-[var(--color-text-secondary)]">
          {t("shop.paymentSimulationHint")}
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
          {t("shop.fraudCard")}
          <br />
          {t("shop.fraudCall")}
          <a
            href={"https://www.mi.com/service/help_center/fraud/"}
            target={"_blank"}
            rel={"noreferrer nofollow"}
            className={"inline-flex text-[var(--action-text)] duration-200 hover:underline"}
          >
            {t("shop.learnMore")}
            <ChevronRightIcon className={"w-5 rtl:rotate-180"} />
          </a>
        </p>
      )}
    </div>
  );
}

async function DetailsPanel({ order }: { order: Order }) {
  const t = await getShopT();
  return (
    <div className={"shop-panel flex min-w-0 flex-col justify-between gap-4 p-6 sm:p-9"}>
      <ul>
        <DetailItem label={t("shop.orderIdLabel")}>{order.orderNumber}</DetailItem>
        <DetailItem label={t("shop.shippingInfo")}>
          {order.recipientName} {order.recipientPhone}
          <br />
          {order.recipientAddress}
          <br />
          <span className={"text-primary"}>{t("shop.addressHint")}</span>
        </DetailItem>
        <DetailItem label={t("shop.productName")}>
          {order.items.map((item) => (
            <Fragment key={item.id}>
              {item.productName} {item.skuName}
              {orderSkuAttributes(item.skuAttributes) && (
                <span className="ms-1 text-xs text-[var(--color-text-secondary)]">
                  ({orderSkuAttributes(item.skuAttributes)})
                </span>
              )}
              <span className={"ms-1 text-[var(--color-text-secondary)]"}>x {item.quantity}</span>
              <br />
            </Fragment>
          ))}
        </DetailItem>
      </ul>
      <div className={"self-end text-center text-xs text-[var(--color-text-muted)]"}>
        <Image
          src={"https://c1.mifile.cn/f/i/15/pay/app-code.png"}
          alt={"qrcode"}
          width={86}
          height={86}
          unoptimized
          className={"mx-auto mb-2.5 size-[86px] rounded-md bg-white"}
        />
        <span>
          {t("shop.trackApp")}
          <br />
          {t("shop.trackOrder")}
        </span>
      </div>
    </div>
  );
}

function DetailItem({ label, children }: PropsWithChildren<{ label: string }>) {
  return (
    <li className={"mb-2 flex leading-[24px]"}>
      <span className={"text-[var(--color-text-secondary)]"}>{label}：</span>
      <span className={"text-[var(--color-text-muted)]"}>{children}</span>
    </li>
  );
}
