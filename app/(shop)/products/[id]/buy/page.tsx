import { getDatabase } from "@/infrastructure/database";
import { readProductLaunch } from "@/modules/product-launch/read";
import { getShopT } from "@/i18n/shop/server";
import ToolBar from "@/components/ui/tool-bar";
import { findProductDetails } from "@/modules/products/read";
import { Metadata } from "next";
import ProductContent from "./product-content";
import ProductDetails from "./product-details";

import SigninTips from "./signin-tips";
import { nativeCustomizationStatus } from "@/modules/customization/published-customization";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await findProductDetails(id);
  const name = product?.name ?? "";
  const t = await getShopT();

  return {
    title: `${name} · ${t("shop.buyNow")} · ${t("shop.store")}`,
    description: product?.description ?? `${name} · ${t("shop.productInfo")}`,
    keywords: [name, t("shop.store")],
  };
}

export default async function BuyProductPage({ params }: { params: Promise<{ id: string }> }) {
  const product = await findProductDetails((await params).id);
  const offer = product
    ? await nativeCustomizationStatus(product.id).catch(() => ({
        required: true as const,
        available: false as const,
      }))
    : null;
  return (
    <>
      <SigninTips />
      <section className={"w-primary grid gap-5 grid-cols-2 pt-8"}>
        <ProductContent
          launch={product ? await readProductLaunch(getDatabase(), product.id) : null}
          nativeRequired={offer?.required === true}
          nativeAvailable={offer?.available === true}
        />
      </section>
      <ProductDetails />
      <ToolBar onlyToTop />
    </>
  );
}
