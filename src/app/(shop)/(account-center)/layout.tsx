"use client";
import { useShopT } from "@/i18n/shop/client";
import UserLayout from "@/components/ui/user-layout";
import { usePathname } from "next/navigation";
import type { PropsWithChildren } from "react";

export default function AccountCenterLayout({ children }: PropsWithChildren) {
  const t = useShopT();
  const pathname = usePathname();
  const label =
    pathname === "/user/addresses"
      ? t("shopHome.shippingAddresses")
      : pathname === "/user/favorites"
        ? t("shopHome.favorites")
        : pathname === "/user"
          ? t("shopHome.accountCenter")
          : pathname.startsWith("/orders/reviews/")
            ? t("shop.reviewService")
            : pathname === "/orders/reviews"
              ? t("shop.reviewOrders")
              : pathname === "/orders"
                ? t("shop.transactionOrders")
                : t("shop.orderDetail");
  return <UserLayout label={label}>{children}</UserLayout>;
}
