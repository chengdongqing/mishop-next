"use client";
import { useShopT } from "@/i18n/shop/client";

import { CartCheckout } from "@/types/cart";
import { ShippingAddress } from "@/types/user";
import { useState } from "react";
import CheckoutAddresses from "./addresses";
import CheckoutBar from "./checkout-bar";
import CheckoutProducts from "./products";
import CheckoutSummary from "./submmary";
import Title from "./title";

interface CheckoutProps {
  addresses: ShippingAddress[];
  checkoutData: CartCheckout;
}

export default function Checkout({ addresses, checkoutData }: CheckoutProps) {
  const t = useShopT();
  const [addressId, setAddressId] = useState<ShippingAddress["id"] | null>(null);
  const address = addresses.find((item) => item.id === addressId) ?? null;

  return (
    <>
      <CheckoutAddresses
        value={address}
        onChange={(item) => setAddressId(item.id)}
        addresses={addresses}
      />
      <CheckoutProducts products={checkoutData.products} />
      <Divider />
      <section className={"flex h-[100] items-center"}>
        <Title className={"!mb-0 w-[150]"}>{t("shop.shippingMethod")}</Title>
        <span className={"text-primary"}>{t("shop.freeShipping")}</span>
      </section>
      <Divider />
      <CheckoutSummary summary={checkoutData.summary} />
      <CheckoutBar products={checkoutData.products} address={address} />
    </>
  );
}

function Divider() {
  return <div className={"border-primary border-t-1"} />;
}
