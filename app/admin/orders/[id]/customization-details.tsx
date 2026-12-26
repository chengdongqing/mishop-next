import type { CustomizationSnapshot } from "@/types/customization";
import { customizationSnapshot } from "@/modules/cart/customization";
import { createAdminT } from "@/i18n/admin/messages";
import CustomizationSummary from "@/components/ui/customization-summary";
import { nativeFeePerUnit } from "@/modules/customization/native-fee-snapshot";
import { buyerUploadDescriptorSchema } from "@/modules/customization/buyer-upload-image";

/** Read the immutable order snapshot, never current catalog data or raw
 * production assets. Authorizations for original downloads are rechecked by the route. */
export default function OrderCustomizationDetails({
  customization,
  lineKey,
  orderId,
  canDownloadOriginals = false,
  quantity = 1,
  locale = "zh-CN",
  t = createAdminT(locale),
}: {
  customization?: CustomizationSnapshot | null;
  lineKey?: string | null;
  orderId?: number;
  canDownloadOriginals?: boolean;
  quantity?: number;
  locale?: string;
  t?: ReturnType<typeof createAdminT>;
}) {
  if (!customization && !lineKey) return null;
  const result = customizationSnapshot.safeParse(customization);
  if (!result.success || !lineKey || !/^[a-f0-9]{64}$/.test(lineKey)) {
    return (
      <p role="status" className="mt-2 text-xs text-red-800">
        {t("order.customUnavailable")}
      </p>
    );
  }
  const snapshot = result.data;
  let feePerUnit: string | undefined;
  try {
    feePerUnit = nativeFeePerUnit(snapshot);
  } catch {
    // A malformed historical pricing snapshot must not fabricate an amount.
  }
  const uploads = new Set<string>();
  if (
    canDownloadOriginals &&
    Number.isSafeInteger(orderId) &&
    orderId! > 0 &&
    Array.isArray(snapshot.production?.uploads)
  ) {
    for (const raw of snapshot.production.uploads) {
      const parsed = buyerUploadDescriptorSchema.safeParse(raw);
      if (parsed.success) uploads.add(parsed.data.uploadId);
    }
  }
  return (
    <div className="mt-3 min-w-0 space-y-2">
      <CustomizationSummary
        display={snapshot.display}
        feePerUnit={feePerUnit}
        quantity={quantity}
        locale={locale}
        className="mt-0"
      />
      {feePerUnit === undefined && (
        <p role="status" className="text-xs text-neutral-500">
          {t("order.customFeeUnavailable")}
        </p>
      )}
      {uploads.size > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs">
          {[...uploads].map((uploadId, index) => (
            <a
              key={uploadId}
              href={`/api/admin/orders/${orderId}/buyer-uploads/${uploadId}`}
              className="text-[var(--action-text)] underline-offset-2 hover:underline focus-visible:underline"
            >
              {t("order.buyerOriginal", { index: index + 1 })}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
