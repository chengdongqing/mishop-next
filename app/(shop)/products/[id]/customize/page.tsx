import { getLocale } from "next-intl/server";
import { shopPrice } from "@/i18n/shop/messages";
import { getShopT } from "@/i18n/shop/server";
import { notFound } from "next/navigation";
import { findProductDetails } from "@/modules/products/read";
import { nativeCheckoutReady } from "@/modules/customization/native-checkout-selection";
import { nativeCustomizationOffer } from "@/modules/customization/public-product";
import { ButtonLink } from "@/components/ui/button";
import CustomizeForm from "./customize-form";
import NativeProductPreview from "@pod/features/native-product-preview/NativeProductPreview";
export async function generateMetadata() {
  const t = await getShopT();
  return {
    title: t("shop.customPreview") + " · " + t("shop.store"),
    robots: { index: false, follow: false },
  };
}
export default async function CustomizePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sku?: string | string[] }>;
}) {
  const product = await findProductDetails((await params).id);
  const skuParam = (await searchParams).sku;
  if (!product || typeof skuParam !== "string" || !/^\d+$/.test(skuParam)) notFound();
  const sku = product.skus.find((s) => s.id === Number(skuParam));
  if (!sku) notFound();
  const offer = await nativeCustomizationOffer(product.id, sku.id).catch(() => ({
    required: true as const,
    available: false as const,
  }));
  if (!offer) notFound();
  const t = await getShopT(),
    locale = await getLocale();
  return (
    <section className="w-primary space-y-6 py-8">
      <header className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-5">
        <div>
          <h1 className="text-3xl font-semibold">{t("shop.customPreview")}</h1>
          <p className="mt-2 text-neutral-600">
            {product.name} · {sku.name} · {shopPrice(locale, sku.price)}
          </p>
        </div>
        <ButtonLink href={`/products/${product.id}/buy`} outlined className="w-auto px-5">
          {t("shop.backShopping")}
        </ButtonLink>
      </header>
      {!offer.available ? (
        <p role="alert" className="rounded bg-orange-50 p-6 text-[#9a3800]">
          {t("shop.customUnavailableMessage")}
        </p>
      ) : offer.kind === "native" ? (
        <NativeProductPreview
          data={offer.data}
          skuId={sku.id}
          attributeRevision={sku.attributeRevision}
          checkout={await nativeCheckoutReady(product.id, sku.id)}
        />
      ) : (
        <CustomizeForm
          projection={offer.projection}
          productId={product.id}
          skuId={sku.id}
          stock={sku.stocks}
          checkout={false}
        />
      )}
    </section>
  );
}
