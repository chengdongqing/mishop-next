"use client";

import { useState } from "react";
import { Modal } from "antd";
import { NextIntlClientProvider } from "next-intl";
import Decimal from "decimal.js";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useAdminT } from "@/i18n/admin/client";
import { useShopFormats, useShopT } from "@/i18n/shop/client";
import { localizedContent } from "@/i18n/localized-content";
import { localeDirection } from "@/i18n/locales";
import { ProductProvider } from "@/contexts/product-context";
import type { Locale } from "@/types/common";
import type {
  DetailProduct,
  ProductSku,
  ProductTranslations,
  ProductAttributeTranslations,
  VariantMedia,
} from "@/types/product";
import ProductGallery from "@/app/[locale]/products/[id]/buy/product-gallery";
import ProductSkus from "@/app/[locale]/products/[id]/buy/product-skus";
import useSkus from "@/app/[locale]/products/[id]/buy/useSkus";
import type { Row } from "./variant-row";
import PreviewButton from "./preview-button";
import { resolveVariantDisplayMedia } from "@/modules/products/variant-media";

function validPrice(value: string) {
  try {
    const amount = new Decimal(value);
    return amount.isFinite() && amount.gte(0);
  } catch {
    return false;
  }
}

function picture(value: string) {
  const url = value.trim();
  return /^(?:https?:\/\/|\/(?!\/))/i.test(url) ? url : "";
}

export function previewSkus(
  rows: Row[],
  axes: string[],
  photo: string,
  locale: Locale,
  config?: VariantMedia | null,
): ProductSku[] {
  const safeConfig = config
    ? {
        ...config,
        groups: config.groups.map((group) => ({
          ...group,
          pictureUrl: picture(group.pictureUrl),
          gallery: group.gallery.map(picture).filter(Boolean),
        })),
      }
    : config;
  const nextId = Math.max(0, ...rows.map((r) => r.id ?? 0)) + 1;
  const names = axes.map((a) => a.trim());
  // Incomplete drafts cannot describe a purchasable SKU. Preview remaining
  // complete combinations instead of crashing on malformed input.
  if (names.some((a) => !a) || new Set(names).size !== names.length) return [];
  return rows.flatMap((row, i) => {
    const values = row.values.map((v) => v.trim());
    if (!validPrice(row.price) || values.length !== names.length || values.some((v) => !v))
      return [];
    return [
      {
        id: row.id ?? nextId + i,
        productId: 0,
        name: row.name,
        displayName: localizedContent(row.name, row.translations, "name", locale),
        price: row.price,
        originalPrice: validPrice(row.originalPrice) ? row.originalPrice : null,
        ...resolveVariantDisplayMedia(
          safeConfig,
          {
            pictureUrl: picture(row.pictureUrl),
            gallery: row.gallery.map(picture).filter(Boolean),
            attributes: names.map((name, j) => ({ name, value: values[j] })),
            mediaOverride: row.mediaOverride,
          },
          picture(photo),
        ),
        stocks: Math.max(0, Math.floor(Number(row.stocks) || 0)),
        limits: Number(row.limits) || null,
        attributes: names.map((name, j) => ({ name, value: values[j] })),
      },
    ];
  });
}

function VariantPreviewContent({ product }: { product: DetailProduct }) {
  const t = useShopT();
  const { price } = useShopFormats();
  const selection = useSkus(product.skus, undefined, "", product.attributeTranslations);
  const sku = selection.activeSku;
  const comparison = sku?.originalPrice && new Decimal(sku.originalPrice).gt(sku.price);
  return (
    <ProductProvider product={product}>
      <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
        <ProductGallery
          compact
          key={sku?.id ?? "empty"}
          pictures={
            sku ? (sku.gallery.length ? sku.gallery : [sku.pictureUrl]) : [product.pictureUrl]
          }
        />
        <div className="shop-panel min-w-0 p-5">
          <h2 className="shop-heading">{product.name}</h2>
          {product.description && (
            <p className="mt-2 text-[var(--color-text-muted)]">{product.description}</p>
          )}
          {sku ? (
            <>
              <div className="py-3">
                <span className="text-primary shop-price text-2xl">{price(sku.price)}</span>
                {comparison && (
                  <del className="ms-2 text-[var(--color-text-muted)]">
                    {price(sku.originalPrice)}
                  </del>
                )}
              </div>
              <div className="border-primary mt-3 border-t-1" />
              <ProductSkus {...selection} />
              <p className="mt-4 text-sm text-[var(--color-text-muted)]">{sku.displayName}</p>
              {!sku.stocks && (
                <p role="status" className="mt-2 text-[var(--color-text-muted)]">
                  {t("shop.outOfStock")}
                </p>
              )}
            </>
          ) : (
            <p role="status">{t("shop.noSku")}</p>
          )}
        </div>
      </div>
    </ProductProvider>
  );
}

export default function VariantPreview({
  rows,
  axes,
  attributeTranslations,
  variantMedia,
  name,
  description,
  photo,
  translations,
  locale,
}: {
  rows: Row[];
  axes: string[];
  attributeTranslations: ProductAttributeTranslations;
  variantMedia?: VariantMedia | null;
  name: string;
  description: string;
  photo: string;
  translations: ProductTranslations;
  locale: Locale;
}) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const product: DetailProduct | null = open
    ? {
        id: 0,
        name: localizedContent(name, translations, "name", locale),
        description: localizedContent(description, translations, "description", locale),
        pictureUrl: picture(photo),
        attributeTranslations,
        skus: previewSkus(rows, axes, photo, locale, variantMedia),
        staticDetails: null,
      }
    : null;
  return (
    <AdminAntdProvider>
      <PreviewButton onClick={() => setOpen(true)} />
      <Modal
        open={open}
        title={t("catalog.variantsPreview")}
        width={1050}
        footer={null}
        destroyOnHidden
        onCancel={() => setOpen(false)}
      >
        {product && (
          <NextIntlClientProvider locale={locale} messages={{}}>
            <div
              className="storefront"
              // The storefront root normally paints a full-page canvas gradient.
              // A preview inside a modal uses the dialog surface instead.
              style={{ background: "transparent" }}
              dir={localeDirection(locale)}
            >
              {product.skus.length < rows.length && (
                <p role="status" className="mb-3 text-sm text-[var(--color-text-muted)]">
                  {t("catalog.variantsPreviewIncomplete")}
                </p>
              )}
              <VariantPreviewContent product={product} />
            </div>
          </NextIntlClientProvider>
        )}
      </Modal>
    </AdminAntdProvider>
  );
}
