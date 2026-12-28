"use client";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useShopT } from "@/i18n/shop/client";
import { PublicLink } from "@/contexts/public-route-locale";
import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";
export default function VisibilityGuard({
  productId,
  children,
}: PropsWithChildren<{ productId: number }>) {
  const commerce = useHomeCommerce();
  const t = useShopT();
  const pathname = usePathname();
  // The purchase island already checks the current authoritative purchasable
  // product. Preserve its independent removal/error handling.
  if (pathname.endsWith("/buy")) return children;
  if (commerce?.status === "ready" && !commerce.rows.has(productId))
    return (
      <section className="w-primary py-12 text-center">
        <p role="status">{t("shop.productRemoved")}</p>
        <PublicLink className="text-primary block mt-4" href="/search?onlyAvailable=1">
          {t("shop.availableProducts")}
        </PublicLink>
      </section>
    );
  return children;
}
