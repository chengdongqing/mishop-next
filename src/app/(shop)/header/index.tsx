"use client";

import { LayoutHeaderNav } from "@/types/layout";
import { usePathname } from "next/navigation";
import MiniHeader from "@/components/layout/mini-header";
import { useCart } from "@/contexts/cart-context";
import { useShopT } from "@/i18n/shop/client";

import NavBar from "./nav-bar";
import TopBar from "./top-bar";

/** Cart, checkout and payment share one persistent header while their bodies stream. */
function CommerceHeader({ pathname }: { pathname: string }) {
  const t = useShopT();
  const { products } = useCart();
  return (
    <MiniHeader
      title={t(
        pathname === "/orders/pay"
          ? "shop.payOrder"
          : pathname === "/cart/checkout"
            ? "shop.confirmOrder"
            : "shop.cartTitle",
      )}
      extra={pathname === "/cart" && products.length > 0 && t("shop.cartHint")}
      sticky={pathname !== "/cart/checkout"}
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
  if (pathname === "/cart" || pathname === "/cart/checkout" || pathname === "/orders/pay") {
    return <CommerceHeader pathname={pathname} />;
  }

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
