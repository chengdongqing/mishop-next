import { siteTitle } from "@/modules/storefront/seo";
import { getShopT } from "@/i18n/shop/server";
import { CheckoutFrame } from "../cart-frame";
import { getCheckoutData } from "@/services/cart";
import { findShippingAddresses } from "@/services/shipping-address";
import { Metadata } from "next";
import Checkout from "./checkout";
import CheckoutIssues from "./checkout-issues";
import { getLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShopT();
  return { title: t("shop.confirmOrder") + " · " + (await siteTitle(t("shop.store"))) };
}

export default async function CheckoutPage() {
  const [result, locale] = await Promise.all([getCheckoutData(), getLocale()]);
  const addresses = result.ok ? await findShippingAddresses() : [];

  return (
    <CheckoutFrame successful={result.ok}>
      {result.ok ? (
        <Checkout checkoutData={result.data} addresses={addresses} />
      ) : (
        <CheckoutIssues issues={result.issues} locale={locale} />
      )}
    </CheckoutFrame>
  );
}
