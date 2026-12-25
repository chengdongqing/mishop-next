import { getShopT } from "@/i18n/shop/server";
import MiniHeader from "@/components/layout/mini-header";
import { getCheckoutData } from "@/services/cart";
import { findShippingAddresses } from "@/services/shipping-address";
import { Metadata } from "next";
import Checkout from "./checkout";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.confirmOrder") + " · " + t("shop.store") };
}

export default async function CheckoutPage() {
  const t = await getShopT();
  const [checkoutData, addresses] = await Promise.all([getCheckoutData(), findShippingAddresses()]);

  return (
    <>
      <MiniHeader title={t("shop.confirmOrder")} />
      <div className={"bg-primary p-[40_0_60]"}>
        <div className={"w-primary shop-panel p-[32px] pb-0"}>
          <Checkout checkoutData={checkoutData} addresses={addresses} />
        </div>
      </div>
    </>
  );
}
