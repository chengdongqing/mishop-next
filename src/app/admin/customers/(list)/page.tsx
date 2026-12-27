import { Suspense } from "react";
import { getLocale } from "next-intl/server";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RoutePagination } from "@/components/ui/pagination";
import AdminPageHeader from "@/components/admin/page-header";
type AdminT = Awaited<ReturnType<typeof getAdminT>>;
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import AdminCollectionView from "@/components/admin/collection-view";
import { CollectionRows, CollectionCards } from "@/components/admin/collection-loading";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { collectionViewClasses } from "@/components/admin/collection-view-styles";
import {
  UserCircleIcon,
  EyeIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowsUpDownIcon,
} from "@heroicons/react/24/outline";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { requireCustomerReader, readCustomers, type CustomerView } from "@/modules/admin/customers";
import type { Query } from "@/lib/query";
import { dateLabel, money } from "../../orders/presentation";
import { customerUrl, parseCustomerView } from "../query";
import { CustomerSearch } from "../controls";
import ProductThumbnail from "../../products/thumbnail";
import { readCustomerPresence } from "@/modules/admin/customer-presence";
import { CustomerPresenceProvider, PresenceBadge } from "../presence";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.customersTitle"), robots: { index: false, follow: false } };
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const labels = {
    all: t("catalog.allCustomers"),
    buyers: t("catalog.buyers"),
    repeat: t("catalog.repeat"),
    new: t("catalog.newCustomers"),
  } as const;
  const { page, view } = parseCustomerView(await searchParams);
  const key = customerUrl(page, view);
  const reader = await requireCustomerReader(key);
  const canViewPresence = reader.canManageCustomers === true;
  const result = readCustomers(page, view, key);
  const data = withPresence(result);
  const filters = Object.keys(labels) as (keyof typeof labels)[];
  return (
    <section className="min-w-0 space-y-5">
      <AdminPageHeader title={t("nav.customers")} description={t("catalog.customerDesc")} />
      <RouteLoadingScope>
        <section data-admin-collection-surface className="min-w-0">
          <AdminCollectionView
            collection="customers"
            refresh
            search={<CustomerSearch view={view} />}
            filters={
              <div className="mt-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
                <RouteSegmentedControl
                  className="max-w-none!"
                  label={t("nav.customers")}
                  value={view.filter}
                  options={filters.map((filter) => ({
                    value: filter,
                    label: (
                      <span className="inline-flex gap-2 items-center whitespace-nowrap">
                        {labels[filter]}
                        <Suspense fallback={<Bar width="20px" height={12} />}>
                          <Count result={result} filter={filter} />
                        </Suspense>
                      </span>
                    ),
                    href: customerUrl(1, { ...view, filter }),
                  }))}
                />
              </div>
            }
            list={
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] table-fixed text-center tabular-nums">
                  <colgroup>
                    {(canViewPresence
                      ? ["21%", "9%", "12%", "14%", "15%", "15%", "14%"]
                      : ["24%", "15%", "14%", "16%", "17%", "14%"]
                    ).map((width, i) => (
                      <col key={i} style={{ width }} />
                    ))}
                  </colgroup>
                  <caption className="sr-only">{t("catalog.customersList")}</caption>
                  <thead className="bg-neutral-50 text-xs text-neutral-600">
                    <tr>
                      <th scope="col" className="px-4 py-4 text-start font-semibold">
                        {t("catalog.namePhone")}
                      </th>
                      {canViewPresence && (
                        <th
                          scope="col"
                          className="px-2 py-4 font-semibold"
                          title={t("catalog.onlineNote")}
                        >
                          {t("catalog.presence")}
                        </th>
                      )}
                      <SortHeader
                        t={t}
                        label={t("catalog.paidOrders")}
                        field="orders"
                        view={view}
                      />
                      <SortHeader
                        t={t}
                        label={t("catalog.totalSpend")}
                        field="amount"
                        view={view}
                      />
                      <th scope="col" className="px-2 py-4 font-semibold">
                        {t("catalog.latestSale")}
                      </th>
                      <SortHeader
                        t={t}
                        label={t("catalog.registration")}
                        field="registered"
                        view={view}
                      />
                      <th scope="col" className="px-2 py-4 font-semibold">
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <Suspense
                    key={key}
                    fallback={
                      <CollectionRows columns={canViewPresence ? 7 : 6} loading count={0}>
                        {null}
                      </CollectionRows>
                    }
                  >
                    <Records data={data} />
                  </Suspense>
                </table>
              </div>
            }
            grid={<CustomerGrid t={t} data={data} view={view} />}
          />
          <div className="mt-5 flex justify-end border-t border-neutral-200 pt-4">
            <Suspense key={key} fallback={<Bar width="180px" height={32} />}>
              <Pages result={result} view={view} />
            </Suspense>{" "}
          </div>
        </section>
      </RouteLoadingScope>
    </section>
  );
}
type CustomerRow = Awaited<ReturnType<typeof readCustomers>>["rows"][number];
function CustomerIdentity({
  t,
  row,
  grid = false,
}: {
  t: AdminT;
  row: CustomerRow;
  grid?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      {!grid &&
        (row.avatarUrl ? (
          <ProductThumbnail src={row.avatarUrl} avatar />
        ) : (
          <UserCircleIcon className="size-10 shrink-0 text-neutral-400" />
        ))}
      <div className="min-w-0">
        <Link
          href={"/admin/customers/" + row.id}
          scroll={false}
          className="block truncate text-sm font-semibold hover:text-primary"
        >
          {row.name || t("catalog.noNickname")}
        </Link>
        <p className="mt-1 text-xs text-neutral-500">
          #{row.id} · {row.phone}
        </p>
        <span
          className={
            "inline-block rounded px-1.5 py-0.5 text-[10px] " +
            (row.enabled === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700")
          }
        >
          {row.enabled === false ? t("catalog.disabled") : t("catalog.normal")}
        </span>
      </div>
    </div>
  );
}
function CustomerAction({ t, row }: { t: AdminT; row: CustomerRow }) {
  return (
    <AdminRowActions>
      <AdminRowAction
        href={"/admin/customers/" + row.id}
        label={t("catalog.viewDetails")}
        icon={<EyeIcon className="size-[18px]" aria-hidden />}
      />
    </AdminRowActions>
  );
}
function CustomerGrid({ t, data, view }: Data & { t: AdminT; view: CustomerView }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 pb-3 text-xs text-neutral-600">
        <span>{t("catalog.sort")}</span>
        <SortLink t={t} label={t("catalog.paidOrders")} field="orders" view={view} />
        <SortLink t={t} label={t("catalog.totalSpend")} field="amount" view={view} />
        <SortLink t={t} label={t("catalog.registration")} field="registered" view={view} />
      </div>
      <Suspense key={customerUrl(1, view)} fallback={<CollectionCards loading count={0} />}>
        <Records data={data} grid />
      </Suspense>
    </div>
  );
}

function SortHeader({
  t,
  label,
  field,
  view,
}: {
  t: AdminT;
  label: string;
  field: CustomerView["sort"];
  view: CustomerView;
}) {
  const active = view.sort === field;
  return (
    <th
      scope="col"
      aria-sort={active ? (view.direction === "asc" ? "ascending" : "descending") : "none"}
      className="px-2 py-4 font-semibold"
    >
      <SortLink t={t} label={label} field={field} view={view} />
    </th>
  );
}
function SortLink({
  t: _unusedT,
  label,
  field,
  view,
}: {
  t: AdminT;
  label: string;
  field: CustomerView["sort"];
  view: CustomerView;
}) {
  const active = view.sort === field;
  const Icon = !active ? ArrowsUpDownIcon : view.direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <Link
      href={customerUrl(1, {
        ...view,
        sort: field,
        direction: active && view.direction === "desc" ? "asc" : "desc",
      })}
      scroll={false}
      className={
        "inline-flex items-center gap-1 " +
        (active ? "text-[var(--action-text)]" : "hover:text-primary")
      }
    >
      {label}
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
    </Link>
  );
}
type Result = ReturnType<typeof readCustomers>;
async function withPresence(result: Result) {
  const { rows, canViewPresence } = await result;
  const ids = canViewPresence ? rows.map((r) => r.id) : [];
  const initial = canViewPresence ? await readCustomerPresence(ids) : [];
  return { rows, canViewPresence, ids, initial };
}
type Data = { data: ReturnType<typeof withPresence> };
async function Count({ result, filter }: { result: Result; filter: CustomerView["filter"] }) {
  const [{ summary }, locale] = await Promise.all([result, getLocale()]);
  return Number(summary[filter]).toLocaleString(locale);
}
async function Pages({ result, view }: { result: Result; view: CustomerView }) {
  const { current, total, size } = await result;
  return (
    <RoutePagination
      compact
      showTotal
      current={current}
      total={total}
      pageSize={size}
      href={customerUrl(2, view)}
    />
  );
}
async function Records({ data, grid = false }: Data & { grid?: boolean }) {
  const [{ rows, canViewPresence, ids, initial }, t] = await Promise.all([data, getAdminT()]);
  return (
    <CustomerPresenceProvider key={ids.join(",")} ids={ids} initial={initial}>
      {grid ? (
        <CollectionCards count={rows.length}>
          {rows.length ? (
            <div
              data-admin-collection-grid
              className={collectionViewClasses.grid}
              aria-label={t("catalog.customerGrid")}
            >
              {rows.map((row) => (
                <article
                  key={row.id}
                  className={collectionViewClasses.card}
                  aria-label={row.name || t("catalog.noNickname")}
                >
                  <Link
                    href={"/admin/customers/" + row.id}
                    scroll={false}
                    className={collectionViewClasses.cardImage}
                    aria-label={t("catalog.viewCustomer", {
                      name: row.name || t("catalog.noNickname"),
                    })}
                  >
                    <ProductThumbnail src={row.avatarUrl} avatar large />
                  </Link>
                  <div className={collectionViewClasses.cardBody}>
                    <CustomerIdentity t={t} row={row} grid />
                    {canViewPresence && (
                      <div className="mt-2">
                        <PresenceBadge id={row.id} />
                      </div>
                    )}
                    <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-neutral-200 pt-3 text-xs">
                      <div>
                        <dt className="mb-1 text-neutral-500">{t("catalog.paidOrders")}</dt>
                        <dd className="text-sm font-semibold tabular-nums">{row.paidCount}</dd>
                      </div>
                      <div>
                        <dt className="mb-1 text-neutral-500">{t("catalog.totalSpend")}</dt>
                        <dd className="text-sm font-semibold tabular-nums">{money(row.amount)}</dd>
                      </div>
                      <div>
                        <dt className="mb-1 text-neutral-500">{t("catalog.latestSale")}</dt>
                        <dd className="text-neutral-600">
                          {dateLabel(row.latest ? new Date(row.latest) : null)}
                        </dd>
                      </div>
                      <div>
                        <dt className="mb-1 text-neutral-500">{t("catalog.registration")}</dt>
                        <dd className="text-neutral-600">{dateLabel(row.createdAt)}</dd>
                      </div>
                    </dl>
                  </div>
                  <div
                    data-admin-collection-card-actions
                    className={collectionViewClasses.cardActions}
                  >
                    <CustomerAction t={t} row={row} />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-neutral-500" role="status">
              {t("catalog.noCustomers")}
            </p>
          )}
        </CollectionCards>
      ) : (
        <CollectionRows columns={canViewPresence ? 7 : 6} count={rows.length}>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-neutral-100 hover:bg-neutral-50">
              <th scope="row" className="p-4 text-start font-normal">
                <CustomerIdentity t={t} row={row} />
              </th>
              {canViewPresence && (
                <td className="px-2 py-4">
                  <PresenceBadge id={row.id} />
                </td>
              )}
              <td className="px-2 py-4 text-sm font-medium">{row.paidCount}</td>
              <td className="px-2 py-4 text-sm font-semibold">{money(row.amount)}</td>
              <td className="px-2 py-4 text-xs text-neutral-600">
                {dateLabel(row.latest ? new Date(row.latest) : null)}
              </td>
              <td className="px-2 py-4 text-xs text-neutral-600">{dateLabel(row.createdAt)}</td>
              <td className="px-2 py-4">
                <CustomerAction t={t} row={row} />
              </td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={canViewPresence ? 7 : 6} className="py-16 text-sm text-neutral-500">
                {t("catalog.noCustomers")}
              </td>
            </tr>
          )}
        </CollectionRows>
      )}
    </CustomerPresenceProvider>
  );
}
