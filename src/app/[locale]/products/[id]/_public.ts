import "server-only";
import { cache } from "react";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { parseLocale, supportedLocales } from "@/i18n/locales";
import { createShopT } from "@/i18n/shop/messages";
import { publicIntroductionByPath } from "@/modules/storefront/public-routes";
import { isRegisteredTemplate } from "@/modules/products/presentation";
import type { DetailProduct } from "@/types/product";
export type Props = { params: Promise<{ locale: string; id: string }> };
const readIntroduction = cache((id: string) => publicIntroductionByPath(id, "on-demand"));

export async function loadPublicProduct(params: Props["params"], templateOnly = false) {
  const { locale: raw, id } = await params;
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const intro = await readIntroduction(id);
  if (!intro) notFound();
  if (templateOnly && !isRegisteredTemplate(intro.detailMode, intro.detailTemplate))
    redirect("/" + locale + "/products/" + (intro.slug ?? intro.id) + "/buy");
  const product: DetailProduct = { ...intro, skus: [] };
  return { product, locale };
}
export async function publicProductMetadata(
  params: Props["params"],
  kind: "overview" | "specs" | "reviews",
) {
  const { product, locale } = await loadPublicProduct(params, kind !== "reviews");
  const t = createShopT(locale);
  const ref = kind === "reviews" ? product.id : (product.slug ?? product.id);
  const suffix = kind === "overview" ? "" : "/" + kind;
  const label = t(
    kind === "overview" ? "shop.overview" : kind === "specs" ? "shop.specs" : "shop.userReviews",
  );
  return {
    title: product.name + " · " + label + " · " + t("shop.store"),
    description:
      kind === "reviews" ? product.name + " · " + label : (product.description ?? product.name),
    alternates: {
      canonical: "/" + locale + "/products/" + ref + suffix,
      languages: Object.fromEntries(
        supportedLocales.map((l) => [l, "/" + l + "/products/" + ref + suffix]),
      ),
    },
  };
}
