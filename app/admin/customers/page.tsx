import Link from "next/link";
import {
  UserCircleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowsUpDownIcon,
} from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { readCustomers, type CustomerView } from "@/modules/admin/customers";
import type { Query } from "@/lib/query";
import { dateLabel, money } from "../orders/presentation";
import { customerUrl, parseCustomerView } from "./query";
import { CustomerPagination, CustomerSearch } from "./controls";
import ProductThumbnail from "../products/thumbnail";
import { readCustomerPresence } from "@/modules/admin/customer-presence";
import { CustomerPresenceProvider, PresenceBadge } from "./presence";

export const metadata = { title: "客户管理 · 商城管理", robots: { index: false, follow: false } };
const labels = {
  all: "全部客户",
  buyers: "成交客户",
  repeat: "复购客户",
  new: "近30天新增",
} as const;
export default async function CustomersPage({ searchParams }: { searchParams: Promise<Query> }) {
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
        <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white via-white to-orange-50 p-6">
          <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
            客户中心 / 客户管理
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">客户管理</h1>
          <p className="mt-2 text-sm text-neutral-600">了解客户消费、复购与订单历史。</p>
        </header>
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
          <div className="border-b border-neutral-200 p-5">
            <CustomerSearch view={view} />
          </div>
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
              <caption className="sr-only">客户列表</caption>
              <thead className="bg-neutral-50 text-xs text-neutral-600">
                <tr>
                  <th scope="col" className="px-4 py-4 text-left font-semibold">
                    客户 / 手机号
                  </th>
                  {canViewPresence && (
                    <th
                      scope="col"
                      className="px-2 py-4 font-semibold"
                      title="最近 5 分钟有上报视为在线"
                    >
                      在线状态
                    </th>
                  )}
                  <SortHeader label="成交订单" field="orders" view={view} />
                  <SortHeader label="累计消费" field="amount" view={view} />
                  <th scope="col" className="px-2 py-4 font-semibold">
                    最近成交
                  </th>
                  <SortHeader label="注册时间" field="registered" view={view} />
                  <th scope="col" className="px-2 py-4 font-semibold">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                    <th scope="row" className="p-4 text-left font-normal">
                      <div className="flex items-center gap-3">
                        {row.avatarUrl ? (
                          <ProductThumbnail src={row.avatarUrl} />
                        ) : (
                          <UserCircleIcon className="size-10 shrink-0 text-neutral-400" />
                        )}
                        <div className="min-w-0">
                          <Link
                            href={"/admin/customers/" + row.id}
                            className="block truncate text-sm font-semibold hover:text-primary"
                          >
                            {row.name || "未设置昵称"}
                          </Link>
                          <p className="mt-1 text-xs text-neutral-500">
                            #{row.id} · {row.phone}
                          </p>
                          <span
                            className={
                              "inline-block rounded px-1.5 py-0.5 text-[10px] " +
                              (row.enabled === false
                                ? "bg-red-50 text-red-700"
                                : "bg-emerald-50 text-emerald-700")
                            }
                          >
                            {row.enabled === false ? "已禁用" : "正常"}
                          </span>
                        </div>
                      </div>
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
                      <ButtonLink
                        href={"/admin/customers/" + row.id}
                        outlined
                        size="small"
                        className="w-auto rounded-md px-3"
                      >
                        查看详情
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td
                      colSpan={canViewPresence ? 7 : 6}
                      className="py-16 text-sm text-neutral-500"
                    >
                      暂无符合条件的客户
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end border-t border-neutral-200 px-5 py-4">
            <CustomerPagination current={current} total={total} size={size} view={view} />
          </div>
        </section>
      </section>
    </CustomerPresenceProvider>
  );
}
function SortHeader({
  label,
  field,
  view,
}: {
  label: string;
  field: CustomerView["sort"];
  view: CustomerView;
}) {
  const active = view.sort === field;
  const Icon = !active ? ArrowsUpDownIcon : view.direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (view.direction === "asc" ? "ascending" : "descending") : "none"}
      className="px-2 py-4 font-semibold"
    >
      <Link
        href={customerUrl(1, {
          ...view,
          sort: field,
          direction: active && view.direction === "desc" ? "asc" : "desc",
        })}
        scroll={false}
        className={
          "inline-flex items-center gap-1 " + (active ? "text-[#ae4200]" : "hover:text-primary")
        }
      >
        {label}
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </th>
  );
}
