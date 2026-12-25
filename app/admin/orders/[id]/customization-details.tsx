import type { CustomizationSnapshot } from "@/types/customization";
import { customizationSnapshot } from "@/modules/cart/customization";
import { createAdminT } from "@/i18n/admin/messages";

/** Read the immutable order snapshot, never current POD catalog data or raw
 * production assets. This is only used inside an authorized order-detail page. */
export default function OrderCustomizationDetails({
  customization,
  lineKey,
  t = createAdminT("zh-CN"),
}: {
  customization?: CustomizationSnapshot | null;
  lineKey?: string | null;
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
  const { display, campaignId, podProductId, designRevision } = result.data;
  return (
    <div className="mt-3 space-y-2 rounded border border-orange-100 bg-orange-50/40 p-3 text-xs">
      <p className="font-semibold text-[var(--action-text)]">{t("order.customTitle")}</p>
      {display.length ? (
        <dl className="space-y-1">
          {display.map(({ label, value }, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-2">
              <dt className="break-words text-neutral-600">{label}</dt>
              <dd className="whitespace-pre-wrap break-all text-neutral-800">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-neutral-600">{t("order.customDefault")}</p>
      )}
      <p className="break-all text-neutral-600">
        {t("order.customInfo", { campaignId, productId: podProductId, revision: designRevision })}
      </p>
    </div>
  );
}
