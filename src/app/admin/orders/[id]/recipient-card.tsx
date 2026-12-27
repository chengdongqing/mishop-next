import type { orderRecipient } from "@/modules/admin/order-recipient";
import type { getAdminT } from "@/i18n/admin/server";

export default function RecipientCard({
  recipient,
  recipientPhone,
  t,
}: ReturnType<typeof orderRecipient> & { t: Awaited<ReturnType<typeof getAdminT>> }) {
  return (
    <section className="min-w-0 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="mb-4 font-semibold">{t("order.recipient")}</h2>
      {recipient ? (
        <>
          <p className="mb-3 text-xs text-neutral-500">{t("order.snapshot")}</p>
          <dl className="space-y-3 text-sm text-neutral-600">
            <div>
              <dt className="text-xs text-neutral-500">{t("order.recipientName")}</dt>
              <dd className="mt-1 break-words font-medium" dir="auto">
                {recipient.name || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("order.recipientPhone")}</dt>
              <dd className="mt-1 break-all tabular-nums">
                <bdi>{recipient.phone || "—"}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("order.address")}</dt>
              <dd className="mt-1 break-words whitespace-pre-wrap leading-relaxed" dir="auto">
                {recipient.address || "—"}
              </dd>
            </div>
          </dl>
          {!recipient.complete && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800"
            >
              {t("order.missingRecipient")}
            </p>
          )}
        </>
      ) : (
        <>
          <dl className="text-sm text-neutral-600">
            <dt className="text-xs text-neutral-500">{t("order.maskedPhone")}</dt>
            <dd className="mt-1 tabular-nums">
              <bdi>{recipientPhone}</bdi>
            </dd>
          </dl>
          <p className="mt-4 text-xs text-neutral-500">{t("order.restricted")}</p>
        </>
      )}
    </section>
  );
}
