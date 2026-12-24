import { mayProcessOrder } from "@/modules/admin/orders";
import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, ArrowsUpDownIcon } from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { OrderStatus, OrderStatusMap, PaymentMethodMap } from "@/enums/order";
import { readAdminOrders, type AdminOrderSearch } from "@/modules/admin/orders";
import type { Query } from "@/lib/query";
import { OrderSearch, OrderPagination } from "./controls";
import { orderUrl, parseOrderView } from "./query";
import { dateLabel, money, OrderBadge } from "./presentation";
import ProductThumbnail from "../products/thumbnail";
import FulfillmentButton from "./fulfillment-button";

export const metadata = { title: "订单管理 · 商城管理", robots: { index: false, follow: false } };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { page, view } = parseOrderView(await searchParams);
  const {
    rows,
    total,
    current,
    pageSize,
    counts,
    operations,
    canSearchCustomers,
    selectedCustomer,
  } = await readAdminOrders(page, view, orderUrl(page, view));
  const statuses = [undefined, ...Object.values(OrderStatus)];
  const totalOrders = counts.reduce((sum, entry) => sum + entry.total, 0);
  return (
    <section className="min-w-0 space-y-5">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white via-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
          交易中心 / 订单管理
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">订单管理</h1>
        <p className="mt-2 text-sm text-neutral-600">
          {view.customer
            ? "当前查看 " + (selectedCustomer?.name ?? "客户 #" + view.customer) + " 的订单"
            : "跟踪订单、支付和配送进度，查看商品与交易明细。"}
        </p>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-200 px-5 pt-5">
          <OrderSearch
            view={view}
            canSearchCustomers={canSearchCustomers}
            selectedCustomer={selectedCustomer}
          />
          <nav className="mt-4 flex flex-wrap gap-1" aria-label="订单状态">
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
                  {status ? OrderStatusMap[status] : "全部订单"}
                  <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] tabular-nums text-neutral-600">
                    {count}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
        <p className="sr-only" role="status">
          共 {total} 笔订单
        </p>
        <div className="overflow-x-auto border-b border-neutral-200">
          <table className="w-full min-w-[930px] table-fixed text-center tabular-nums">
            <colgroup>
              {["22%", "23%", "10%", "10%", "11%", "10%", "14%"].map((width, i) => (
                <col key={i} style={{ width }} />
              ))}
            </colgroup>
            <caption className="sr-only">订单列表</caption>
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <SortHeader label="订单号 / 下单时间" field="created" view={view} left />
                <th scope="col" className="px-3 py-4 text-left font-semibold">
                  商品
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  客户
                </th>
                <SortHeader label="件数" field="quantity" view={view} />
                <SortHeader label="应付金额" field="amount" view={view} />
                <th scope="col" className="px-2 py-4 font-semibold">
                  订单状态
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-neutral-100 align-middle hover:bg-neutral-50"
                >
                  <th scope="row" className="px-4 py-4 text-left font-normal">
                    <Link
                      href={"/admin/orders/" + row.id}
                      className="block break-all text-xs font-semibold text-neutral-900 hover:text-primary"
                    >
                      {row.number}
                    </Link>
                    <p className="mt-1 text-[11px] text-neutral-500">{dateLabel(row.createdAt)}</p>
                  </th>
                  <td className="px-3 py-4 text-left">
                    <div className="flex min-w-0 items-center gap-2">
                      <ProductThumbnail src={row.items[0]?.picture} />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-sm font-medium">
                          {row.items[0]?.name ?? "商品明细缺失"}
                        </p>
                        {row.items.length > 1 && (
                          <p className="mt-1 text-[11px] text-neutral-500">
                            另有 {row.items.length - 1} 种商品
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-4 text-xs">
                    <p className="truncate" title={row.userName ?? undefined}>
                      {row.userName ?? "匿名用户"}
                    </p>
                    <p className="mt-1 text-[11px] text-neutral-500"># {row.userId}</p>
                  </td>
                  <td className="px-2 py-4 text-sm font-medium">{row.quantity}</td>
                  <td className="px-2 py-4">
                    <p className="text-sm font-semibold">{money(row.amount)}</p>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {row.paymentTime
                        ? row.paymentMethod
                          ? PaymentMethodMap[row.paymentMethod]
                          : "已支付"
                        : "未支付"}
                    </p>
                  </td>
                  <td className="px-2 py-4">
                    <OrderBadge status={row.status} />
                  </td>
                  <td className="px-2 py-4">
                    <div className="flex flex-col items-center gap-2">
                      <ButtonLink
                        href={"/admin/orders/" + row.id}
                        outlined
                        size="small"
                        className="w-auto rounded-md px-3"
                      >
                        查看详情
                      </ButtonLink>
                      {mayProcessOrder(operations, row.status) &&
                        (row.paymentTime || row.status === OrderStatus.PENDING_PAYMENT) && (
                          <FulfillmentButton
                            key={row.status}
                            id={row.id}
                            number={row.number}
                            status={row.status}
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
                    没有符合条件的订单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end px-5 py-4">
          <OrderPagination current={current} total={total} size={pageSize} view={view} />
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
      className={"py-4 font-semibold " + (left ? "px-4 text-left" : "px-2")}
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
