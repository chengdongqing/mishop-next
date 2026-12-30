"use client";
import { useShopT } from "@/i18n/shop/client";

import { dynamicTabPath, primaryDynamicTab } from "@/modules/products/dynamic-tabs";
import { isRegisteredTemplate, dynamicTemplateId } from "@/modules/products/presentation";
import { createProductUrl } from "@/lib/utils";
import { ButtonLink } from "@/components/ui/button";
import { DetailProduct } from "@/types/product";
import { PublicLink as Link, usePublicHref } from "@/contexts/public-route-locale";
import { useHomeCommerce } from "@/contexts/home-commerce-context";
import { useParams, usePathname } from "next/navigation";
import { PropsWithChildren } from "react";

export default function Links({ product }: { product: DetailProduct }) {
  const t = useShopT();
  const { id } = product;
  const { id: routeRef } = useParams<{ id: string }>();
  const base = createProductUrl(product);
  // Incoming ID URLs remain valid, but links should always prefer the saved
  // slug. Reflect the active tab for both slug and numeric ID URLs.
  const aliasBase = createProductUrl({ id, slug: routeRef });
  const tabLink = (suffix: string, rootAlias = false) => ({
    href: base + suffix,
    activeHrefs: [aliasBase + suffix, ...(rootAlias ? [base, aliasBase] : [])],
  });

  return (
    <div className={"flex flex-wrap items-center gap-1"}>
      {isRegisteredTemplate(product.detailMode, product.detailTemplate) && (
        <>
          {product.dynamicTabs?.length ? (
            product.dynamicTabs.map((tab) => (
              <ProductLink
                key={tab.slug}
                {...tabLink(
                  dynamicTabPath(tab.slug),
                  tab.slug === primaryDynamicTab(product.dynamicTabs ?? [])?.slug,
                )}
              >
                {tab.label}
              </ProductLink>
            ))
          ) : (
            <>
              <ProductLink {...tabLink("")}>{t("shop.overview")}</ProductLink>
              {!dynamicTemplateId(product.detailTemplate) && (
                <ProductLink {...tabLink("/specs")}>{t("shop.specs")}</ProductLink>
              )}
            </>
          )}
        </>
      )}
      <ProductLink {...tabLink("/reviews")}>{t("shop.userReviews")}</ProductLink>
      <BuyNowButton id={id} productBase={base} available={product.skus.some((s) => s.stocks > 0)} />
    </div>
  );
}

function ProductLink({
  children,
  href,
  activeHrefs = [],
}: PropsWithChildren<{ href: string; activeHrefs?: string[] }>) {
  const localize = usePublicHref();
  const pathname = usePathname();
  const active = [href, ...activeHrefs].some((path) => pathname === localize(path));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        "shop-option px-3 py-2 font-medium hover:bg-[var(--shop-surface-soft)] hover:text-primary cursor-pointer " +
        (active
          ? "bg-[var(--shop-surface-soft)] text-primary"
          : "text-[var(--color-text-secondary)]")
      }
    >
      {children}
    </Link>
  );
}

function BuyNowButton({
  id,
  productBase,
  available,
}: {
  id: number;
  productBase: string;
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
    <ButtonLink href={localize(productBase + "/buy")} size={"small"} className="ms-2">
      {stockAvailable ? t("shop.buyNow") : t("shop.viewProduct")}
    </ButtonLink>
  );
}
