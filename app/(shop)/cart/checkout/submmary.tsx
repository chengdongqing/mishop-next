import { useShopFormats } from "@/i18n/shop/client";
import { useShopT } from "@/i18n/shop/client";
import { CartCheckout } from "@/types/cart";
import { PropsWithChildren, ReactNode } from "react";

export default function CheckoutSummary({ summary }: { summary: CartCheckout["summary"] }) {
  const { price, count } = useShopFormats();
  const t = useShopT();
  return (
    <section className={"flex justify-end py-5"}>
      <div className={"shop-soft-panel grid grid-cols-2 items-end gap-2 px-6 py-4 text-end"}>
        <SummaryItem label={t("shop.productCount")}>{count(summary.productsCount)}</SummaryItem>
        <SummaryItem label={t("shop.productsTotal")}>{price(summary.productsAmount)}</SummaryItem>
        <SummaryItem label={t("shop.discount")}>-{price(summary.discountAmount)}</SummaryItem>
        <SummaryItem label={t("shop.shippingFee")}>{price(summary.shippingFee)}</SummaryItem>
        <SummaryItem label={<span className={"leading-[35px]"}>{t("shop.payable")}</span>}>
          <span className={"me-1 shop-price text-[28px]"}>{price(summary.payableAmount)}</span>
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
