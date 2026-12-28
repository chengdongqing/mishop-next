import { Suspense } from "react";
import AdminPageHeader from "@/components/admin/page-header";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { CollectionRows } from "@/components/admin/collection-loading";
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
  const t = await getAdminT();
  const { page, view } = parseAfterSaleView(await searchParams);
  const result = adminAfterSales(page, view);
  const key = afterSaleUrl(page, view);
  const tabs = [undefined, ...(Object.keys(afterSaleLabels) as AfterSaleState[])].map((value) => ({
    value,
    label: value ? t(`order.afterSale.${value}`) : t("order.all"),
  }));
  return (
    <div className="space-y-5">
      <AdminPageHeader title={t("nav.returns")} description={t("order.afterSalesDescription")} />
      {view.orderId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
          <Link
            href={`/admin/orders/${view.orderId}`}
            scroll={false}
            className="text-[var(--action-text)] hover:underline"
          >
            {t("order.afterSaleScope")} · #{view.orderId}
          </Link>
          <Link href="/admin/after-sales" className="text-[var(--action-text)] hover:underline">
            {t("order.allAfterSales")}
          </Link>
        </div>
      )}
      <RouteLoadingScope>
        <section data-admin-collection-surface className="min-w-0">
          <div data-admin-collection-toolbar className="border-b border-neutral-200 px-5 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-auto">
                <AfterSaleSearch view={view} />
              </div>
              <AdminRouteRefreshButton />
            </div>
            <div className="mt-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
              <RouteSegmentedControl
                className="max-w-none!"
                label={t("order.afterSalesStatus")}
                value={String(view.state ?? "all")}
                options={tabs.map(({ label, value }) => ({
                  value: String(value ?? "all"),
                  href: afterSaleUrl(1, { ...view, state: value }),
                  label: (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      {label}
                      <span className="min-w-5 text-xs tabular-nums">
                        <Suspense key={key} fallback={<Bar width="20px" height={12} />}>
                          <Count result={result} value={value} />
                        </Suspense>
                      </span>
                    </span>
                  ),
                }))}
              />
            </div>
          </div>
          <div data-admin-collection-view="list" className="overflow-x-auto">
            <table className="w-full min-w-[740px] table-fixed text-start">
              <colgroup>
                {["24%", "40%", "16%", "20%"].map((width, i) => (
                  <col key={i} style={{ width }} />
                ))}
              </colgroup>
              <thead className="text-xs text-neutral-600">
                <tr>
                  <th scope="col" className="px-4 py-4 text-start">
                    {t("order.numberTime")}
                  </th>
                  <th scope="col" className="px-3 py-4 text-start">
                    {t("order.afterSaleReason")}
                  </th>
                  <th scope="col" className="px-3 py-4 text-center">
                    {t("order.afterSalesStatus")}
                  </th>
                  <th scope="col" className="px-3 py-4 text-center">
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <Suspense
                key={key}
                fallback={
                  <CollectionRows columns={4} count={0} loading>
                    {null}
                  </CollectionRows>
                }
              >
                <Results result={result} />
              </Suspense>
            </table>
          </div>
          <div className="mt-5 flex justify-end border-t border-neutral-200 pt-4">
            <Suspense key={key} fallback={<Bar width="180px" height={32} />}>
              <AfterSalePagination result={result} view={view} />
            </Suspense>
          </div>
        </section>
      </RouteLoadingScope>
    </div>
  );
}
type Data = { result: ReturnType<typeof adminAfterSales> };
async function Count({ result, value }: Data & { value?: AfterSaleState }) {
  const { counts } = await result;
  return value === undefined
    ? counts.reduce((sum, c) => sum + c.total, 0)
    : (counts.find((c) => c.state === value)?.total ?? 0);
}
async function AfterSalePagination({
  result,
  view,
}: Data & { view: ReturnType<typeof parseAfterSaleView>["view"] }) {
  const { current, total, size } = await result;
  return (
    <RoutePagination
      compact
      showTotal
      current={current}
      total={total}
      pageSize={size}
      href={afterSaleUrl(2, view)}
    />
  );
}
async function Results({ result }: Data) {
  const [{ canReview, canReceive, refundDetails, rows, events }, t, locale] = await Promise.all([
    result,
    getAdminT(),
    getLocale(),
  ]);
  return (
    <CollectionRows columns={4} count={rows.length}>
      {!rows.length && (
        <tr>
          <td colSpan={4} className="py-16 text-center text-sm text-neutral-500">
            {t("order.afterSalesNoRequests")}
          </td>
        </tr>
      )}
      {rows.map(({ request: r, number }) => (
        <tr key={r.id}>
          <td className="p-4 align-top">
            <Link
              href={`/admin/orders/${r.orderId}`}
              scroll={false}
              className="font-medium hover:text-primary underline"
            >
              {number}
            </Link>
            <p className="mt-1 text-xs text-neutral-500">
              {t("order.afterSalesNumber")} #{r.id} · {t("order.customer")} #{r.userId} ·{" "}
              {r.createdAt.toLocaleString(locale, { timeZone: "Asia/Shanghai" })}
            </p>
          </td>
          <td className="px-3 py-4 align-top break-words">
            <p className="text-sm">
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
          </td>
          <td className="px-3 py-4 text-center align-top">
            <span className="inline-block rounded-full px-2 py-1 bg-orange-50 text-xs text-orange-800">
              {t(`order.afterSale.${r.state}`)}
            </span>
            <p className="mt-1 text-sm font-semibold tabular-nums">¥{r.amount}</p>
          </td>
          <td className="px-3 py-4 text-center align-top">
            {canReview && r.state === "requested" && (
              <div className="flex flex-wrap justify-center gap-2">
                <AfterSaleControl admin action="approve" id={r.id} />
                <AfterSaleControl admin action="reject" id={r.id} />
              </div>
            )}
            {canReview && r.state === "refund_pending" && (
              <div className="flex flex-wrap justify-center items-center gap-2 text-sm">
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
          </td>
        </tr>
      ))}
    </CollectionRows>
  );
}
