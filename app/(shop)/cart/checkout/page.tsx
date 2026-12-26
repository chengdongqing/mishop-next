import { getShopT } from "@/i18n/shop/server";
import MiniHeader from "@/components/layout/mini-header";
import { getCheckoutData } from "@/services/cart";
import { findShippingAddresses } from "@/services/shipping-address";
import { Metadata } from "next";
import Checkout from "./checkout";
import CheckoutIssues from "./checkout-issues";
import { getLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.confirmOrder") + " · " + t("shop.store") };
}

export default async function CheckoutPage() {
  const t = await getShopT();
  const [result, locale] = await Promise.all([getCheckoutData(), getLocale()]);
  const addresses = result.ok ? await findShippingAddresses() : [];

  return (
    <>
      <MiniHeader title={t("shop.confirmOrder")} />
      <div className={"bg-primary p-[40_0_60]"}>
        <div
          className={
            result.ok ? "w-primary shop-panel p-[32px] pb-0" : "w-primary shop-panel p-[32px]"
          }
        >
          {result.ok ? (
            <Checkout checkoutData={result.data} addresses={addresses} />
          ) : (
            <CheckoutIssues issues={result.issues} locale={locale} />
          )}
        </div>
      </div>
    </>
  );
}
