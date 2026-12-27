import { RoutePagination } from "@/components/ui/pagination";
import { mayProcessOrder } from "@/modules/admin/orders";
import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, ArrowsUpDownIcon } from "@heroicons/react/24/outline";
import { Suspense } from "react";
import { forbidden } from "next/navigation";
import AdminPageHeader from "@/components/admin/page-header";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { CollectionRows } from "@/components/admin/collection-loading";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { EyeIcon } from "@heroicons/react/24/outline";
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
  const callback = orderUrl(page, view);
  const reader = await requireCatalogReader(callback);
  if (!reader.canReadOrders) forbidden();
  const data = readAdminOrders(page, view, callback);
  const canSearchCustomers = reader.canReadCustomers === true;
  const defaultDescription = view.customer
    ? t("order.viewCustomerOrders", { name: t("order.customer") + " #" + view.customer })
    : t("order.listDescription");
  return (
    <section className="min-w-0 space-y-5">
      <AdminPageHeader
        title={t("nav.orders")}
        description={
          view.customer ? (
            <Suspense fallback={defaultDescription}>
              <CustomerOrderDescription data={data} fallback={defaultDescription} />
            </Suspense>
          ) : (
            defaultDescription
          )
        }
      />
      <RouteLoadingScope>
        <OrderCollection
          data={data}
          view={view}
          locale={locale}
          canSearchCustomers={canSearchCustomers}
        />
      </RouteLoadingScope>
    </section>
  );
}

type OrderData = Awaited<ReturnType<typeof readAdminOrders>>;

async function CustomerOrderDescription({
  data,
  fallback,
}: {
  data: Promise<OrderData>;
  fallback: string;
}) {
  const [t, result] = await Promise.all([getAdminT(), data]);
  return result.selectedCustomer
    ? t("order.viewCustomerOrders", { name: result.selectedCustomer.name })
    : fallback;
}

async function OrderCount({
  result,
  status,
}: {
  result: Promise<OrderData>;
  status?: OrderStatus;
}) {
  const { counts } = await result;
  return status
    ? (counts.find((row) => row.status === status)?.total ?? 0)
    : counts.reduce((sum, row) => sum + row.total, 0);
}

async function SelectedCustomer({
  result,
  fallback,
}: {
  result: Promise<OrderData>;
  fallback: string;
}) {
  const { selectedCustomer: c } = await result;
  return c ? c.name + (c.phone === "—" ? "" : " · " + c.phone) : fallback;
}

async function OrderPagination({
  result,
  view,
}: {
  result: Promise<OrderData>;
  view: AdminOrderSearch;
}) {
  const data = await result;
  const t = await getAdminT();
  return (
    <>
      <p className="sr-only" role="status">
        {t("order.total", { total: data.total })}
      </p>{" "}
      <RoutePagination
        compact
        showTotal
        current={data.current}
        total={data.total}
        pageSize={data.pageSize}
        href={orderUrl(2, view)}
      />
    </>
  );
}

async function OrderRows({ result, locale }: { result: Promise<OrderData>; locale: string }) {
  const [data, t] = await Promise.all([result, getAdminT()]);
  const { rows } = data;
  return (
    <CollectionRows columns={7} count={rows.length} imageColumn={1}>
      {rows.map((row) => (
        <tr key={row.id} className="border-t border-neutral-100 align-middle hover:bg-neutral-50">
          <th scope="row" className="px-4 py-4 text-start font-normal">
            <Link
              href={"/admin/orders/" + row.id}
              scroll={false}
              className="block break-all text-xs font-semibold text-neutral-900 hover:text-primary"
            >
              {row.number}
            </Link>
            <p className="mt-1 text-[11px] text-neutral-500">{dateLabel(row.createdAt, locale)}</p>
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
              <p className="mt-1 text-xs text-[var(--action-text)]">{t("order.simulationBadge")}</p>
            )}
          </td>
          <td className="px-2 py-4">
            <AdminRowActions>
              <AdminRowAction
                label={t("order.viewDetail")}
                href={"/admin/orders/" + row.id}
                icon={<EyeIcon className="size-[18px] shrink-0" aria-hidden="true" />}
              />
              {(row.status === OrderStatus.PENDING_PAYMENT ||
                (!row.localCustomizationTest && !row.simulatedPayment) ||
                (row.simulatedPayment && data.simulationAllowed)) &&
                mayProcessOrder(data.operations, row.status) &&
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
            </AdminRowActions>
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
    </CollectionRows>
  );
}

async function OrderCollection({
  data,
  view,
  locale,
  canSearchCustomers,
}: {
  data: Promise<OrderData>;
  view: AdminOrderSearch;
  locale: string;
  canSearchCustomers: boolean;
}) {
  const t = await getAdminT();
  const statuses = [undefined, ...Object.values(OrderStatus)];
  const key = orderUrl(1, view);
  const customerLabel = view.customer ? t("order.customerPicker.id", { id: view.customer }) : "";
  return (
    <section data-admin-collection-surface className="min-w-0">
      <div data-admin-collection-toolbar className="border-b border-neutral-200 px-5 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <OrderSearch
              view={view}
              canSearchCustomers={canSearchCustomers}
              selectedCustomer={
                view.customer ? (
                  <Suspense fallback={customerLabel}>
                    <SelectedCustomer result={data} fallback={customerLabel} />
                  </Suspense>
                ) : undefined
              }
            />
          </div>
          <AdminRouteRefreshButton />
        </div>
        <div className="mt-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
          <RouteSegmentedControl
            className="max-w-none!"
            label={t("order.listStatus")}
            value={view.status ?? "all"}
            options={statuses.map((status) => {
              const value = status ?? "all";
              return {
                value,
                href: orderUrl(1, { ...view, status }),
                label: (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    {status ? t(`order.status.${status}`) : t("order.allOrders")}
                    <span className="inline-flex min-w-5 justify-center rounded-full bg-neutral-100 px-1.5 text-[11px] tabular-nums text-neutral-600">
                      <Suspense
                        key={key}
                        fallback={
                          <span
                            aria-hidden="true"
                            className="my-1 h-3 w-4 rounded bg-neutral-200 motion-safe:animate-pulse"
                          />
                        }
                      >
                        <OrderCount status={status} result={data} />
                      </Suspense>
                    </span>
                  </span>
                ),
              };
            })}
          />
        </div>
      </div>
      <div data-admin-collection-view="list">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[930px] table-fixed text-center tabular-nums">
            <colgroup>
              {["20%", "23%", "10%", "9%", "11%", "11%", "16%"].map((width, i) => (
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
            <Suspense
              key={key}
              fallback={
                <CollectionRows columns={7} count={0} imageColumn={1} loading>
                  {null}
                </CollectionRows>
              }
            >
              <OrderRows result={data} locale={locale} />
            </Suspense>
          </table>
        </div>
      </div>
      <div className="mt-5 flex justify-end border-t border-[var(--glass-border)] pt-4">
        <Suspense
          key={key}
          fallback={
            <div
              className="h-8 w-48 rounded-full bg-neutral-100 motion-safe:animate-pulse"
              aria-hidden="true"
            />
          }
        >
          <OrderPagination result={data} view={view} />
        </Suspense>
      </div>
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
