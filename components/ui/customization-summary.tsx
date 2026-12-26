import Decimal from "decimal.js";
import clsx from "clsx";
import { createShopT, shopPrice } from "@/i18n/shop/messages";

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
        value: safeValue || t("shop.customBlank"),
        color: color && /^#[0-9a-f]{6}$/i.test(rawValue) ? rawValue : undefined,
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
  className,
}: {
  display?: readonly DisplayEntry[];
  feePerUnit?: string;
  quantity?: number;
  locale: string;
  printTestOnly?: boolean;
  printTestReason?: string;
  className?: string;
}) {
  const t = createShopT(locale);
  const entries = formatCustomizationDisplay(display, locale);
  const fee = feeAmount(feePerUnit, quantity);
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
          {entries.map(({ label, value, color }, index) => (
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
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{t("shop.customNoRecordedOptions")}</p>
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
