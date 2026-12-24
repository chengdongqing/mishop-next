import Link from "next/link";
import { adminAfterSales } from "@/modules/after-sales/service";
import { afterSaleKind, afterSaleLabels } from "@/modules/after-sales/states";
import type { Query } from "@/lib/query";
import { parseAfterSaleView, afterSaleUrl } from "./query";
import { AfterSaleSearch, AfterSalePagination } from "./controls";
import type { AfterSaleState } from "@/modules/after-sales/states";
import AfterSaleControl from "@/components/admin/after-sale-controls";
export const metadata = { title: "售后管理 · 商城管理" };
export default async function AfterSalesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { page, view } = parseAfterSaleView(await searchParams);
  const { canReview, canReceive, rows, events, counts, total, current, size } =
    await adminAfterSales(page, view);
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="text-xs font-semibold text-[var(--action-text)] mb-2">订单中心</p>
        <h1 className="text-3xl font-semibold">售后管理</h1>
        <p className="text-sm text-neutral-600 mt-2">
          审核整单售后，处理退货及待退款申请；支付退款尚未接入，不会将待退款误标为到账。
        </p>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 space-y-4 border-b border-neutral-200">
          <nav className="flex flex-wrap gap-2" aria-label="售后状态">
            {[
              ["全部", undefined],
              ...Object.entries(afterSaleLabels).map(([key, label]) => [label, key]),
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
        {!rows.length && <p className="text-center p-8 text-neutral-500">暂无售后申请。</p>}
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
                  售后 #{r.id} · 客户 #{r.userId} ·{" "}
                  {r.createdAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded px-2 py-1 bg-orange-50 text-sm text-orange-800">
                  {afterSaleLabels[r.state]}
                </span>
                <p className="mt-1 text-sm font-semibold">¥{r.amount}</p>
              </div>
            </div>
            <p className="mt-3 text-sm">
              <strong>{afterSaleKind[r.kind]}</strong> · {r.reason}
            </p>
            {r.response && <p className="mt-1 text-sm text-neutral-600">处理说明：{r.response}</p>}
            {r.expressNumber && (
              <p className="mt-1 text-sm text-neutral-600">
                退货物流：{r.expressCompany} · {r.expressNumber}
              </p>
            )}
            {!!events[r.id]?.length && (
              <details className="mt-3 text-sm rounded-lg bg-neutral-50 p-3">
                <summary className="text-neutral-600 cursor-pointer">
                  操作记录（{events[r.id]?.length}）
                </summary>
                <ol className="mt-3 space-y-2 border-l border-neutral-200 pl-3">
                  {events[r.id]?.map((event) => (
                    <li key={event.id}>
                      <p>
                        {event.previous
                          ? afterSaleLabels[event.previous as AfterSaleState] + " → "
                          : ""}
                        {afterSaleLabels[event.next as AfterSaleState]}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {event.actorType === "admin" ? "管理员" : "客户"} #{event.actorId} ·{" "}
                        {event.createdAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
                      </p>
                      {event.note && <p className="text-neutral-600">{event.note}</p>}
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {canReview && r.state === "requested" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <AfterSaleControl action="approve" id={r.id} />
                <AfterSaleControl action="reject" id={r.id} />
              </div>
            )}
            {canReceive && r.state === "return_sent" && (
              <div className="mt-3">
                <AfterSaleControl action="receive-return" id={r.id} />
              </div>
            )}
          </div>
        ))}
        <div className="flex justify-end p-4">
          <AfterSalePagination current={current} total={total} size={size} view={view} />
        </div>
      </section>
    </div>
  );
}
