"use client";

import { LayoutHeaderNav } from "@/types/layout";
import { usePathname } from "next/navigation";
import MiniHeader from "@/components/layout/mini-header";
import { useCart } from "@/contexts/cart-context";
import { useShopT } from "@/i18n/shop/client";

import NavBar from "./nav-bar";
import TopBar from "./top-bar";

/** These two pages share a real, persistent header while their body streams. */
function CartHeader({ checkout }: { checkout: boolean }) {
  const t = useShopT();
  const { products } = useCart();
  return (
    <MiniHeader
      title={t(checkout ? "shop.confirmOrder" : "shop.cartTitle")}
      extra={!checkout && products.length > 0 && t("shop.cartHint")}
    />
  );
}

export default function Header({
  navsPromise,
  hotNamesPromise,
  refreshHotNames = false,
}: {
  navsPromise: Promise<LayoutHeaderNav[]>;
  hotNamesPromise: Promise<string[]>;
  refreshHotNames?: boolean;
}) {
  const pathname = usePathname();
  if (pathname === "/cart" || pathname === "/cart/checkout") {
    return <CartHeader checkout={pathname === "/cart/checkout"} />;
  }
  if (pathname === "/orders/pay") return null;

  return (
    <header>
      <TopBar />
      <NavBar
        navsPromise={navsPromise}
        hotNamesPromise={hotNamesPromise}
        refreshHotNames={refreshHotNames}
      />
    </header>
  );
}
