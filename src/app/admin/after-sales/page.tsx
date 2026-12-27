import { RoutePagination } from "@/components/ui/pagination";
import Link from "next/link";
import { adminAfterSales } from "@/modules/after-sales/service";
import { afterSaleLabels } from "@/modules/after-sales/states";
import type { Query } from "@/lib/query";
import { parseAfterSaleView, afterSaleUrl } from "./query";
import { AfterSaleSearch } from "./controls";
import type { AfterSaleState } from "@/modules/after-sales/states";
import { getLocale } from "next-intl/server";
import { getAdminT } from "@/i18n/admin/server";
import RefundButton from "./refund-button";
import AfterSaleControl from "@/components/admin/after-sale-controls";
export async function generateMetadata() {
  const t = await getAdminT();
  return {
    title: `${t("nav.returns")} · ${t("order.adminMeta")}`,
    robots: { index: false, follow: false },
  };
}
export default async function AfterSalesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const { page, view } = parseAfterSaleView(await searchParams);
  const { canReview, canReceive, refundDetails, rows, events, counts, total, current, size } =
    await adminAfterSales(page, view);
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <p className="text-xs font-semibold text-[var(--action-text)] mb-2">
          {t("order.afterSalesCenter")}
        </p>
        <h1 className="text-3xl font-semibold">{t("nav.returns")}</h1>
        <p className="text-sm text-neutral-600 mt-2">{t("order.afterSalesDescription")}</p>
      </header>
      {view.orderId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
          <Link
            href={`/admin/orders/${view.orderId}`}
            className="text-[var(--action-text)] hover:underline"
          >
            {t("order.afterSaleScope")} · #{view.orderId}
          </Link>
          <Link href="/admin/after-sales" className="text-[var(--action-text)] hover:underline">
            {t("order.allAfterSales")}
          </Link>
        </div>
      )}
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 space-y-4 border-b border-neutral-200">
          <nav className="flex flex-wrap gap-2" aria-label={t("order.afterSalesStatus")}>
            {[
              [t("order.all"), undefined],
              ...Object.keys(afterSaleLabels).map((key) => [
                t(`order.afterSale.${key as AfterSaleState}`),
                key,
              ]),
            ].map(([label, state]) => {
              const key = state as AfterSaleState | undefined;
              const n = key
                ? (counts.find((c) => c.state === key)?.total ?? 0)
                : counts.reduce((sum, c) => sum + c.total, 0);
              return (
                <Link
                  key={label}
                  scroll={false}
                  href={afterSaleUrl(1, { ...view, state: key })}
                  aria-current={view.state === key ? "page" : undefined}
                  className={
                    "rounded-lg px-3 py-2 text-sm " +
                    (view.state === key
                      ? "bg-orange-50 text-orange-800 font-semibold"
                      : "text-neutral-600 hover:bg-neutral-100")
                  }
                >
                  {label} <span className="tabular-nums text-xs">{n}</span>
                </Link>
              );
            })}
          </nav>
          <AfterSaleSearch view={view} />
        </div>
        {!rows.length && (
          <p className="text-center p-8 text-neutral-500">{t("order.afterSalesNoRequests")}</p>
        )}
        {rows.map(({ request: r, number }) => (
          <div key={r.id} className="border-b border-neutral-100 last:border-0 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Link
                  href={`/admin/orders/${r.orderId}`}
                  className="font-medium hover:text-primary underline"
                >
                  {number}
                </Link>
                <p className="mt-1 text-xs text-neutral-500">
                  {t("order.afterSalesNumber")} #{r.id} · {t("order.customer")} #{r.userId} ·{" "}
                  {r.createdAt.toLocaleString(locale, { timeZone: "Asia/Shanghai" })}
                </p>
              </div>
              <div className="text-end">
                <span className="inline-block rounded px-2 py-1 bg-orange-50 text-sm text-orange-800">
                  {t(`order.afterSale.${r.state}`)}
                </span>
                <p className="mt-1 text-sm font-semibold">¥{r.amount}</p>
              </div>
            </div>
            <p className="mt-3 text-sm">
              <strong>{t(`order.afterSaleKind.${r.kind}`)}</strong> · {r.reason}
            </p>
            {r.response && (
              <p className="mt-1 text-sm text-neutral-600">
                {t("order.response")}：{r.response}
              </p>
            )}
            {r.expressNumber && (
              <p className="mt-1 text-sm text-neutral-600">
                {t("order.returnShipping")}：{r.expressCompany} · {r.expressNumber}
              </p>
            )}
            {!!events[r.id]?.length && (
              <details className="mt-3 text-sm rounded-lg bg-neutral-50 p-3">
                <summary className="text-neutral-600 cursor-pointer">
                  {t("order.afterSaleHistory")}（{events[r.id]?.length}）
                </summary>
                <ol className="mt-3 space-y-2 border-s border-neutral-200 ps-3">
                  {events[r.id]?.map((event) => (
                    <li key={event.id}>
                      <p>
                        {event.previous
                          ? t(`order.afterSale.${event.previous as AfterSaleState}`) + " → "
                          : ""}
                        {t(`order.afterSale.${event.next as AfterSaleState}`)}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {event.actorType === "admin" ? t("header.admin") : t("order.customer")} #
                        {event.actorId} ·{" "}
                        {event.createdAt.toLocaleString(locale, { timeZone: "Asia/Shanghai" })}
                      </p>
                      {event.note && <p className="text-neutral-600">{event.note}</p>}
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {canReview && r.state === "requested" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <AfterSaleControl admin action="approve" id={r.id} />
                <AfterSaleControl admin action="reject" id={r.id} />
              </div>
            )}
            {canReview && r.state === "refund_pending" && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                {refundDetails[r.id]?.state && (
                  <span>
                    {t(
                      `order.refund.state.${refundDetails[r.id].state}` as Parameters<typeof t>[0],
                    )}
                  </span>
                )}
                {refundDetails[r.id]?.available && refundDetails[r.id]?.state !== "review" ? (
                  <RefundButton id={r.id} amount={r.amount} state={refundDetails[r.id].state} />
                ) : (
                  <span className="text-neutral-500">{t("order.refund.unavailable")}</span>
                )}
              </div>
            )}
            {canReceive && r.state === "return_sent" && (
              <div className="mt-3">
                <AfterSaleControl admin action="receive-return" id={r.id} />
              </div>
            )}
          </div>
        ))}
        <div className="flex justify-end p-4">
          <RoutePagination
            compact
            showTotal
            current={current}
            total={total}
            pageSize={size}
            href={afterSaleUrl(2, view)}
          />
        </div>
      </section>
    </div>
  );
}
