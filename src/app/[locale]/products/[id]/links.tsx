"use client";
import { useShopT } from "@/i18n/shop/client";

import { isRegisteredTemplate } from "@/modules/products/presentation";
import { ButtonLink } from "@/components/ui/button";
import { DetailProduct } from "@/types/product";
import { PublicLink as Link, usePublicHref } from "@/contexts/public-route-locale";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useParams, usePathname } from "next/navigation";
import { PropsWithChildren } from "react";

export default function Links({ product }: { product: DetailProduct }) {
  const t = useShopT();
  const { id, slug } = product;
  const { id: routeRef } = useParams<{ id: string }>();
  const ref = routeRef ?? slug ?? id;

  return (
    <div className={"flex flex-wrap items-center gap-1"}>
      {isRegisteredTemplate(product.detailMode, product.detailTemplate) && (
        <>
          <ProductLink href={`/products/${ref}`}>{t("shop.overview")}</ProductLink>
          <ProductLink href={`/products/${ref}/specs`}>{t("shop.specs")}</ProductLink>
        </>
      )}
      <ProductLink href={`/products/${ref}/reviews`}>{t("shop.userReviews")}</ProductLink>
      <BuyNowButton id={id} productRef={ref} available={product.skus.some((s) => s.stocks > 0)} />
    </div>
  );
}

function ProductLink({ children, href }: PropsWithChildren<{ href: string }>) {
  return (
    <Link
      href={href}
      className={
        "shop-option px-3 py-2 font-medium hover:bg-[var(--shop-surface-soft)] hover:text-primary cursor-pointer text-[var(--color-text-secondary)]"
      }
    >
      {children}
    </Link>
  );
}

function BuyNowButton({
  id,
  productRef,
  available,
}: {
  id: number;
  productRef: string | number;
  available: boolean;
}) {
  const t = useShopT();
  const live = useHomeCommerce();
  const pathname = usePathname();
  const localize = usePublicHref();

  if (pathname.endsWith("/buy")) {
    return null;
  }

  const stockAvailable = live
    ? live.status === "ready" && live.rows.get(id)?.availability === "available"
    : available;
  return (
    <ButtonLink href={localize(`/products/${productRef}/buy`)} size={"small"} className="ms-2">
      {stockAvailable ? t("shop.buyNow") : t("shop.viewProduct")}
    </ButtonLink>
  );
}
