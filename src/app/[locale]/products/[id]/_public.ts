import { catalogSeo } from "@/modules/storefront/seo";
import "server-only";
import { createProductUrl } from "@/lib/utils";
import { cache } from "react";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { parseLocale, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { publicIntroductionByPath } from "@/modules/storefront/public-routes";
import { primaryDynamicTab } from "@/modules/products/dynamic-tabs";
import { isRegisteredTemplate } from "@/modules/products/presentation";
import type { DetailProduct } from "@/types/product";
export type Props = { params: Promise<{ locale: string; id: string }> };
const readIntroduction = cache((id: string, locale: ReturnType<typeof parseLocale>) =>
  publicIntroductionByPath(id, "on-demand", locale),
);

export async function loadPublicProduct(params: Props["params"], templateOnly = false) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const intro = await readIntroduction(id, locale);
  if (!intro) notFound();
  if (templateOnly && !isRegisteredTemplate(intro.detailMode, intro.detailTemplate))
    redirect("/" + locale + createProductUrl(intro) + "/buy");
  const product: DetailProduct = { ...intro, skus: [] };
  return { product, locale };
}
export async function publicProductMetadata(
  params: Props["params"],
  kind: "overview" | "specs" | "reviews",
) {
  const { product, locale } = await loadPublicProduct(params, kind !== "reviews");
  const t = createShopT(locale);
  const base = createProductUrl(product);
  const suffix = kind === "overview" ? "" : "/" + kind;
  const dynamicLabel =
    kind === "overview"
      ? primaryDynamicTab(product.dynamicTabs ?? [])?.label
      : kind === "specs"
        ? product.dynamicTabs?.find((tab) => tab.slug === "specs")?.label
        : undefined;
  const label =
    dynamicLabel ??
    t(kind === "overview" ? "shop.overview" : kind === "specs" ? "shop.specs" : "shop.userReviews");
  return {
    ...(await catalogSeo(
      "product:" + product.id,
      t("shop.store"),
      product.name,
      product.description,
      kind === "overview" ? undefined : label,
    )),
    alternates: {
      canonical: "/" + locale + base + suffix,
      languages: Object.fromEntries(supportedLocales.map((l) => [l, "/" + l + base + suffix])),
    },
  };
}
