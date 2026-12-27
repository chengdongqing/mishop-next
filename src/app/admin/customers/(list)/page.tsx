import { RoutePagination } from "@/components/ui/pagination";
import AdminPageHeader from "@/components/admin/page-header";
type AdminT = Awaited<ReturnType<typeof getAdminT>>;
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import AdminCollectionView from "@/components/admin/collection-view";
import { collectionViewClasses } from "@/components/admin/collection-view-styles";
import {
  UserCircleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowsUpDownIcon,
} from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { readCustomers, type CustomerView } from "@/modules/admin/customers";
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
  const { current, total, size, summary, rows, canViewPresence } = await readCustomers(
    page,
    view,
    customerUrl(page, view),
  );
  const filters = Object.keys(labels) as (keyof typeof labels)[];
  const ids = canViewPresence ? rows.map((row) => row.id) : [];
  const initial = canViewPresence ? await readCustomerPresence(ids) : [];
  return (
    <CustomerPresenceProvider key={ids.join(",")} ids={ids} initial={initial}>
      <section className="min-w-0 space-y-5">
        <AdminPageHeader
          eyebrow={t("catalog.customerCenter")}
          title={t("nav.customers")}
          description={t("catalog.customerDesc")}
        />
        <div className="grid grid-cols-4 gap-3">
          {filters.map((filter) => (
            <Link
              key={filter}
              href={customerUrl(1, { ...view, filter })}
              scroll={false}
              className={
                "rounded-xl border bg-white p-4 shadow-sm transition-colors " +
                (view.filter === filter
                  ? "border-orange-400"
                  : "border-neutral-200 hover:border-orange-300")
              }
              aria-current={view.filter === filter ? "page" : undefined}
            >
              <p className="text-xs text-neutral-500">{labels[filter]}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {Number(summary[filter]).toLocaleString("zh-CN")}
              </p>
            </Link>
          ))}
        </div>
        <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
          <AdminCollectionView
            collection="customers"
            search={<CustomerSearch view={view} />}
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
                  <tbody>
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
                        <td className="px-2 py-4 text-xs text-neutral-600">
                          {dateLabel(row.createdAt)}
                        </td>
                        <td className="px-2 py-4">
                          <CustomerAction t={t} row={row} />
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td
                          colSpan={canViewPresence ? 7 : 6}
                          className="py-16 text-sm text-neutral-500"
                        >
                          {t("catalog.noCustomers")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            }
            grid={<CustomerGrid t={t} rows={rows} canViewPresence={canViewPresence} view={view} />}
          />
          <div className="flex justify-end border-t border-neutral-200 px-5 py-4">
            <RoutePagination
              compact
              showTotal
              current={current}
              total={total}
              pageSize={size}
              href={customerUrl(2, view)}
            />
          </div>
        </section>
      </section>
    </CustomerPresenceProvider>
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
    <ButtonLink
      href={"/admin/customers/" + row.id}
      outlined
      size="small"
      className="w-auto rounded-md px-3"
    >
      {t("catalog.viewDetails")}
    </ButtonLink>
  );
}
function CustomerGrid({
  t,
  rows,
  canViewPresence,
  view,
}: {
  t: AdminT;
  rows: CustomerRow[];
  canViewPresence: boolean;
  view: CustomerView;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 border-b border-neutral-200 px-5 py-3 text-xs text-neutral-600">
        <span>{t("catalog.sort")}</span>
        <SortLink t={t} label={t("catalog.paidOrders")} field="orders" view={view} />
        <SortLink t={t} label={t("catalog.totalSpend")} field="amount" view={view} />
        <SortLink t={t} label={t("catalog.registration")} field="registered" view={view} />
      </div>
      {rows.length ? (
        <div className={collectionViewClasses.grid} aria-label={t("catalog.customerGrid")}>
          {rows.map((row) => (
            <article
              key={row.id}
              className={collectionViewClasses.card}
              aria-label={row.name || t("catalog.noNickname")}
            >
              <Link
                href={"/admin/customers/" + row.id}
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
              <div className={collectionViewClasses.cardActions}>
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
