import { RoutePagination } from "@/components/ui/pagination";
import { mayProcessOrder } from "@/modules/admin/orders";
import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, ArrowsUpDownIcon } from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { OrderStatus } from "@/enums/order";
import { readAdminOrders, type AdminOrderSearch } from "@/modules/admin/orders";
import type { Query } from "@/lib/query";
import { OrderSearch } from "../controls";
import { orderUrl, parseOrderView } from "../query";
import { dateLabel, money, OrderBadge } from "../presentation";
import ProductThumbnail from "../../products/thumbnail";
import FulfillmentButton from "../fulfillment-button";
import { getAdminT } from "@/i18n/admin/server";
import { getLocale } from "next-intl/server";

export async function generateMetadata() {
  const t = await getAdminT();
  return {
    title: `${t("nav.orders")} · ${t("order.adminMeta")}`,
    robots: { index: false, follow: false },
  };
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const { page, view } = parseOrderView(await searchParams);
  const {
    rows,
    total,
    current,
    pageSize,
    counts,
    operations,
    simulationAllowed,
    canSearchCustomers,
    selectedCustomer,
  } = await readAdminOrders(page, view, orderUrl(page, view));
  const statuses = [undefined, ...Object.values(OrderStatus)];
  const totalOrders = counts.reduce((sum, entry) => sum + entry.total, 0);
  return (
    <section className="min-w-0 space-y-5">
      <header className="rounded-2xl border admin-page-hero admin-page-hero-soft p-6">
        <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
          {t("order.center")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{t("nav.orders")}</h1>
        <p className="mt-2 text-sm text-neutral-600">
          {view.customer
            ? t("order.viewCustomerOrders", {
                name: selectedCustomer?.name || t("order.customer") + " #" + view.customer,
              })
            : t("order.listDescription")}
        </p>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-200 px-5 pt-5">
          <OrderSearch
            view={view}
            canSearchCustomers={canSearchCustomers}
            selectedCustomer={selectedCustomer}
          />
          <nav className="mt-4 flex flex-wrap gap-1" aria-label={t("order.listStatus")}>
            {statuses.map((status) => {
              const active = view.status === status;
              const count = status
                ? (counts.find((row) => row.status === status)?.total ?? 0)
                : totalOrders;
              return (
                <Link
                  key={status ?? "all"}
                  href={orderUrl(1, { ...view, status })}
                  scroll={false}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex items-center gap-1.5 rounded-t-lg px-3 py-3 text-sm font-medium " +
                    (active
                      ? "border-b-2 border-[#ff6700] bg-orange-50 text-[#ae4200]"
                      : "text-neutral-600 hover:bg-neutral-50")
                  }
                >
                  {status ? t(`order.status.${status}`) : t("order.allOrders")}
                  <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] tabular-nums text-neutral-600">
                    {count}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
        <p className="sr-only" role="status">
          {t("order.total", { total })}
        </p>
        <div className="overflow-x-auto border-b border-neutral-200">
          <table className="w-full min-w-[930px] table-fixed text-center tabular-nums">
            <colgroup>
              {["22%", "23%", "10%", "10%", "11%", "10%", "14%"].map((width, i) => (
                <col key={i} style={{ width }} />
              ))}
            </colgroup>
            <caption className="sr-only">{t("nav.orderList")}</caption>
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <SortHeader label={t("order.numberTime")} field="created" view={view} left />
                <th scope="col" className="px-3 py-4 text-start font-semibold">
                  {t("order.product")}
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  {t("order.customer")}
                </th>
                <SortHeader label={t("order.itemCount")} field="quantity" view={view} />
                <SortHeader label={t("order.payable")} field="amount" view={view} />
                <th scope="col" className="px-2 py-4 font-semibold">
                  {t("order.listStatus")}
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  {t("common.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-neutral-100 align-middle hover:bg-neutral-50"
                >
                  <th scope="row" className="px-4 py-4 text-start font-normal">
                    <Link
                      href={"/admin/orders/" + row.id}
                      className="block break-all text-xs font-semibold text-neutral-900 hover:text-primary"
                    >
                      {row.number}
                    </Link>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {dateLabel(row.createdAt, locale)}
                    </p>
                  </th>
                  <td className="px-3 py-4 text-start">
                    <div className="flex min-w-0 items-center gap-2">
                      <ProductThumbnail src={row.items[0]?.picture} />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-medium">
                          {row.items[0]?.name ?? t("order.itemMissing")}
                        </p>
                        {row.items.length > 1 && (
                          <p className="mt-1 text-[11px] text-neutral-500">
                            {t("order.otherProducts", { count: row.items.length - 1 })}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-4 text-xs">
                    <p className="truncate" title={row.userName ?? undefined}>
                      {row.userName ?? t("order.anonymous")}
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-500"># {row.userId}</p>
                  </td>
                  <td className="px-2 py-4 text-sm font-medium">{row.quantity}</td>
                  <td className="px-2 py-4">
                    <p className="text-sm font-semibold">{money(row.amount)}</p>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {row.paymentTime
                        ? row.paymentMethod
                          ? t(`order.payment.${row.paymentMethod}`)
                          : t("order.paid")
                        : t("order.unpaid")}
                    </p>
                  </td>
                  <td className="px-2 py-4">
                    <OrderBadge status={row.status} label={t(`order.status.${row.status}`)} />
                    {(row.localCustomizationTest || row.simulatedPayment) && (
                      <p className="mt-1 text-xs text-[var(--action-text)]">
                        {t("order.simulationBadge")}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-4">
                    <div className="flex flex-col items-center gap-2">
                      <ButtonLink
                        href={"/admin/orders/" + row.id}
                        outlined
                        size="small"
                        className="w-auto rounded-md px-3"
                      >
                        {t("order.viewDetail")}
                      </ButtonLink>
                      {(row.status === OrderStatus.PENDING_PAYMENT ||
                        (!row.localCustomizationTest && !row.simulatedPayment) ||
                        (row.simulatedPayment && simulationAllowed)) &&
                        mayProcessOrder(operations, row.status) &&
                        (row.paymentTime || row.status === OrderStatus.PENDING_PAYMENT) && (
                          <FulfillmentButton
                            key={row.status}
                            id={row.id}
                            number={row.number}
                            status={row.status}
                            simulation={!!row.simulatedPayment}
                            compact
                          />
                        )}
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="py-16 text-sm text-neutral-500">
                    {t("order.noMatching")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end px-5 py-4">
          <RoutePagination
            compact
            showTotal
            current={current}
            total={total}
            pageSize={pageSize}
            href={orderUrl(2, view)}
          />
        </div>
      </section>
    </section>
  );
}
function SortHeader({
  label,
  field,
  view,
  left = false,
}: {
  label: string;
  field: AdminOrderSearch["sort"];
  view: AdminOrderSearch;
  left?: boolean;
}) {
  const active = view.sort === field;
  const Icon = !active ? ArrowsUpDownIcon : view.direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (view.direction === "asc" ? "ascending" : "descending") : "none"}
      className={"py-4 font-semibold " + (left ? "px-4 text-start" : "px-2")}
    >
      <Link
        href={orderUrl(1, {
          ...view,
          sort: field,
          direction: active && view.direction === "desc" ? "asc" : "desc",
        })}
        scroll={false}
        className={
          "inline-flex items-center justify-center gap-1 " +
          (active ? "text-[#ae4200]" : "hover:text-primary")
        }
      >
        {label}
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      </Link>
    </th>
  );
}
