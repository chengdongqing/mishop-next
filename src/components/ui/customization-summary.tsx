"use client";

import Decimal from "decimal.js";
import clsx from "clsx";
import { createShopT, shopPrice } from "@/i18n/shop/messages";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ImagePreview } from "@/components/ui/image-preview";
import ProductImage from "@/components/ui/product-image";
import { nativeUploadIdValid } from "@pod/contracts/api/native-buyer-upload";

type DisplayEntry = { label: string; value: string };

/** The immutable snapshot supplies display-only labels and values. This last
 * presentation boundary prevents older snapshots' resource references and
 * opaque identifiers from being shown as buyer-facing product information. */
function isInternalReference(value: string) {
  return (
    /(?:\/api\/customization\/|\/pod-(?:assets|fonts|upload|demo)\/|blob:|data:(?:image|font)\/|file:\/\/|\/Users\/|\/private\/tmp\/)/i.test(
      value,
    ) ||
    /^(?:https?:\/\/\S+|[a-f0-9]{32}|[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(
      value.trim(),
    )
  );
}
export function formatCustomizationDisplay(
  display: readonly DisplayEntry[] | undefined,
  locale: string,
) {
  const t = createShopT(locale);
  return (Array.isArray(display) ? display : []).flatMap((entry) => {
    if (!entry || typeof entry.label !== "string" || typeof entry.value !== "string") return [];
    const rawLabel = entry.label.trim();
    const rawValue = entry.value;
    const normalizedValue = rawValue.trim();
    const photo = normalizedValue === "已上传图片";
    const font = rawLabel.endsWith(" · 字体");
    const color = rawLabel.endsWith(" · 颜色") || /^#[0-9a-f]{6}$/i.test(rawValue);
    const safeLabel =
      !rawLabel || isInternalReference(rawLabel) || rawLabel === "定制选项"
        ? t("shop.customField")
        : font
          ? rawLabel.slice(0, -5) + " · " + t("shop.customFont")
          : rawLabel.endsWith(" · 颜色")
            ? rawLabel.slice(0, -5) + " · " + t("shop.customColor")
            : rawLabel;
    const safeValue = photo
      ? t("shop.customUploadedPhoto")
      : ["已选择图案", "已选择资源", "已选择素材"].includes(normalizedValue)
        ? t("shop.customSelectedOption")
        : isInternalReference(rawValue)
          ? t("shop.customRecordedOption")
          : rawValue;
    // Keep empty answers explicit: they were part of the frozen selection;
    // do not substitute live defaults or fabricate missing choices.
    return [
      {
        label: safeLabel,
        value: safeValue.trim() ? safeValue : t("shop.customBlank"),
        color: color && /^#[0-9a-f]{6}$/i.test(rawValue) ? rawValue : undefined,
        photo,
      },
    ];
  });
}
function feeAmount(feePerUnit: string | undefined, quantity: number) {
  if (
    !feePerUnit ||
    !/^\d{1,8}(?:\.\d{1,2})?$/.test(feePerUnit) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1
  )
    return undefined;
  const unit = new Decimal(feePerUnit);
  return unit.isPositive() ? unit.mul(quantity).toFixed(2) : undefined;
}
export default function CustomizationSummary({
  display,
  feePerUnit,
  quantity = 1,
  locale,
  printTestOnly = false,
  printTestReason,
  photoIds,
  adminOrderId,
  adminOriginalDownloadLabels,
  effectPreviewUrl,
  className,
}: {
  display?: readonly DisplayEntry[];
  feePerUnit?: string;
  quantity?: number;
  locale: string;
  printTestOnly?: boolean;
  printTestReason?: string;
  photoIds?: readonly string[];
  adminOrderId?: number;
  adminOriginalDownloadLabels?: Readonly<Record<string, string>>;
  effectPreviewUrl?: string;
  className?: string;
}) {
  const t = createShopT(locale);
  const entries = formatCustomizationDisplay(display, locale);
  const fee = feeAmount(feePerUnit, quantity);
  const ids = [...new Set((photoIds ?? []).filter(nativeUploadIdValid))].slice(0, 10);
  const adminPhotoScope = adminOrderId && Number.isSafeInteger(adminOrderId) && adminOrderId > 0;
  const urls = ids.map((id) =>
    adminPhotoScope
      ? `/api/admin/orders/${adminOrderId}/buyer-uploads/${id}?preview=1`
      : `/api/customization/buyer-uploads/${id}/preview`,
  );
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const effectUrl =
    effectPreviewUrl &&
    /^\/api\/(?:customization\/effect-previews\/(?:cart|orders)\/[1-9]\d*|customization\/guest-effect-previews\/[a-f0-9]{64}|admin\/orders\/[1-9]\d*\/effect-preview\/[1-9]\d*)$/.test(
      effectPreviewUrl,
    )
      ? effectPreviewUrl
      : undefined;
  const previewUrls = effectUrl ? [...urls, effectUrl] : urls;
  const photoRows = entries.flatMap((entry, index) => (entry.photo ? [index] : []));
  // A normal frozen native snapshot records its upload descriptors in the same
  // order as its visible answers. Do not guess labels for malformed records.
  const mapPhotos = urls.length > 0 && photoRows.length === urls.length;
  function photoButton(index: number) {
    const src = urls[index];
    const label = t("shop.customPhotoPreview", { index: index + 1 });
    const originalLabel = adminPhotoScope ? adminOriginalDownloadLabels?.[ids[index]] : undefined;
    const thumbnail = (
      <button
        key={src}
        type="button"
        aria-label={label}
        className="cursor-pointer overflow-hidden rounded-md border border-[var(--color-border)] bg-[#fff] hover:border-[var(--action-text)]"
        onClick={() => setPreviewIndex(index)}
      >
        <ProductImage src={src} alt={label} width={48} height={48} loading="lazy" />
      </button>
    );
    if (!originalLabel) return thumbnail;
    return (
      <span
        key={src}
        className="inline-flex min-w-0 max-w-full flex-col items-start gap-1 align-top"
      >
        {thumbnail}
        <a
          href={`/api/admin/orders/${adminOrderId}/buyer-uploads/${ids[index]}`}
          className="text-xs text-[var(--action-text)] underline-offset-2 hover:underline focus-visible:underline"
        >
          {originalLabel}
        </a>
      </span>
    );
  }
  return (
    <section
      aria-label={t("shop.customDetails")}
      className={clsx(
        "mt-2 min-w-0 space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--shop-surface-soft)] p-3 text-xs font-normal text-[var(--color-text-secondary)]",
        className,
      )}
      data-customization-summary
    >
      <h4 className="font-medium text-[var(--color-text-primary)]">{t("shop.customDetails")}</h4>
      {entries.length ? (
        <dl className="space-y-1.5">
          {entries.map(({ label, value, color, photo }, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
              <dt className="break-words">
                <bdi>{label}</bdi>
              </dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words text-[var(--color-text-primary)]">
                {color && (
                  <span
                    aria-hidden
                    className="me-1.5 inline-block size-3 rounded-full border border-[var(--color-border)] align-middle"
                    style={{ backgroundColor: color }}
                  />
                )}
                {photo && mapPhotos ? (
                  <>
                    {photoButton(photoRows.indexOf(index))}
                    <bdi className="sr-only">{value}</bdi>
                  </>
                ) : (
                  <bdi>{value}</bdi>
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{t("shop.customNoRecordedOptions")}</p>
      )}
      {urls.length > 0 && !mapPhotos && (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
          <dt>{t("shop.customUploadedPhoto")}</dt>
          <dd className="flex flex-wrap gap-2">{urls.map((_, index) => photoButton(index))}</dd>
        </dl>
      )}
      {effectUrl && (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 border-t border-[var(--color-border)] pt-2">
          <dt className="break-words font-medium text-[var(--color-text-primary)]">
            {t("shop.customEffectImage")}
          </dt>
          <dd className="min-w-0">
            <button
              type="button"
              aria-label={t("shop.effectPreview")}
              className="block max-w-full cursor-pointer overflow-hidden rounded-md border border-[var(--color-border)] bg-[#fff] hover:border-[var(--action-text)]"
              onClick={() => setPreviewIndex(urls.length)}
            >
              <ProductImage
                src={effectUrl}
                alt={t("shop.customEffectImage")}
                width={104}
                height={104}
                loading="lazy"
                className="max-w-full"
              />
            </button>
          </dd>
        </dl>
      )}
      {previewIndex !== null &&
        previewUrls[previewIndex] &&
        createPortal(
          <ImagePreview
            urls={previewUrls}
            index={previewIndex}
            onClose={() => setPreviewIndex(null)}
          />,
          document.getElementById("popup") ?? document.body,
        )}
      {fee && (
        <p className="flex flex-wrap justify-between gap-1 border-t border-[var(--color-border)] pt-2">
          <span>{t("shop.customFeeIncluded")}</span>
          <strong className="text-[var(--color-text-primary)]">
            {shopPrice(locale, fee)}
            {quantity > 1 && (
              <span className="block font-normal">
                {shopPrice(locale, feePerUnit!)} × {quantity}
              </span>
            )}
          </strong>
        </p>
      )}
      {printTestOnly && (
        <p
          role="status"
          className="rounded border border-[var(--color-border)] p-2 text-[var(--color-error)]"
        >
          {t(printTestReason ? "shop.customPrintTestOnly" : "shop.customLocalSimulation")}
          {printTestReason === "print_resolution" && (
            <span className="block mt-1">{t("shop.nativeCheckoutPrintResolution")}</span>
          )}
          {printTestReason === "print_unverified" && (
            <span className="block mt-1">{t("shop.nativeCheckoutPrintUnverified")}</span>
          )}
        </p>
      )}
    </section>
  );
}
