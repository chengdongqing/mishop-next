import { mayProcessOrder } from "@/modules/admin/orders";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { readAdminOrder } from "@/modules/admin/orders";
import { OrderStatus, OrderStatusMap, PaymentMethodMap } from "@/enums/order";
import ProductThumbnail from "../../products/thumbnail";
import { OrderBadge, dateLabel, money } from "../presentation";
import { afterSaleRequests } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { afterSaleLabels, activeStates } from "@/modules/after-sales/states";
import FulfillmentButton from "../fulfillment-button";

export const metadata = { title: "订单详情 · 商城管理", robots: { index: false, follow: false } };
export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const order = await readAdminOrder(Number(id));
  if (!order) notFound();
  const sales = await getDatabase()
    .select({ id: afterSaleRequests.id, state: afterSaleRequests.state })
    .from(afterSaleRequests)
    .where(eq(afterSaleRequests.orderId, order.id))
    .orderBy(desc(afterSaleRequests.id));
  const blocked = sales.some((r) => activeStates.includes(r.state));
  const timeline = [
    ["订单创建", order.createdAt],
    ["支付成功", order.events?.paymentAt ?? order.paymentTime],
    ["配货完成", order.events?.packingAt],
    ["出库发货", order.events?.shippedAt],
    ["订单完成", order.events?.completedAt],
    ["订单取消", order.events?.canceledAt],
    ["退款记录", order.events?.refundedAt],
  ] as const;
  return (
    <section className="space-y-5">
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" />
        返回订单管理
      </Link>
      <header className="flex items-start justify-between gap-4 rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <div>
          <p className="mb-2 text-xs text-neutral-500">订单详情</p>
          <h1 className="break-all text-2xl font-semibold">{order.number}</h1>
          <p className="mt-2 text-sm text-neutral-500">下单时间 {dateLabel(order.createdAt)}</p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <OrderBadge status={order.status} />
          {sales.length > 0 && !order.canAccessReturns && (
            <span>售后：{afterSaleLabels[sales[0].state]}</span>
          )}
          {sales.length > 0 && order.canAccessReturns && (
            <Link href="/admin/after-sales" className="text-sm text-orange-800 hover:underline">
              售后：{afterSaleLabels[sales[0].state]}
            </Link>
          )}
          {!blocked &&
            mayProcessOrder(order.operations, order.status) &&
            (order.paymentTime || order.status === OrderStatus.PENDING_PAYMENT) && (
              <FulfillmentButton
                key={order.status}
                id={order.id}
                number={order.number}
                status={order.status}
              />
            )}
        </div>
      </header>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">交易金额</h2>
          <p className="mb-4 text-2xl font-semibold text-[#ae4200]">{money(order.amount)}</p>
          <dl className="space-y-2 text-sm text-neutral-600">
            <div className="flex justify-between">
              <dt>商品金额</dt>
              <dd>{money(order.productsAmount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>运费</dt>
              <dd>{money(order.shippingFee)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>优惠</dt>
              <dd>{money(order.discountAmount)}</dd>
            </div>
          </dl>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">客户与支付</h2>
          <dl className="space-y-3 text-sm text-neutral-600">
            <div>
              <dt className="text-xs text-neutral-500">购买用户</dt>
              <dd>
                {order.userName ?? "匿名用户"} · #{order.userId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">收货联系电话（脱敏）</dt>
              <dd>{order.recipientPhone}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">支付方式 / 时间</dt>
              <dd>
                {order.paymentMethod ? PaymentMethodMap[order.paymentMethod] : "—"} ·{" "}
                {dateLabel(order.paymentTime)}
              </dd>
            </div>
          </dl>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">配送信息</h2>
          <dl className="space-y-3 text-sm text-neutral-600">
            <div>
              <dt className="text-xs text-neutral-500">快递公司</dt>
              <dd>{order.expressCompany || "暂无配送记录"}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">快递单号</dt>
              <dd className="break-all">{order.expressNumber || "—"}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-200 p-5 font-semibold">
          商品明细 · {order.quantity} 件
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-center tabular-nums">
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th className="px-5 py-3 text-left">商品 / 规格</th>
                <th>单价</th>
                <th>数量</th>
                <th>小计</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-t border-neutral-100 text-sm">
                  <th scope="row" className="p-4 text-left font-normal">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail src={item.pictureUrl} />
                      <div>
                        <p className="font-semibold">{item.productName}</p>
                        <p className="text-xs text-neutral-500">{item.skuName}</p>
                      </div>
                    </div>
                  </th>
                  <td>{money(item.price)}</td>
                  <td>{item.quantity}</td>
                  <td>{money(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!order.items.length && (
          <p className="p-5 text-center text-sm text-neutral-500">暂无商品明细</p>
        )}
      </section>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-5 font-semibold">订单进度</h2>
        <ol className="space-y-4 border-l border-neutral-200 pl-5">
          {timeline
            .filter(([, time]) => !!time)
            .map(([label, time]) => (
              <li key={label} className="relative text-sm">
                <span className="absolute -left-[25px] top-1 size-2 rounded-full bg-[#ff6700]" />
                <p className="font-medium">{label}</p>
                <p className="mt-1 text-xs text-neutral-500">{dateLabel(time)}</p>
              </li>
            ))}
        </ol>
      </section>
      {!!order.audit.length && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">履约操作记录</h2>
          <ul className="space-y-3 text-sm">
            {order.audit.map((event) => (
              <li key={event.id} className="border-b border-neutral-100 pb-3 last:border-none">
                <p>
                  {OrderStatusMap[event.previousStatus as OrderStatus]} →{" "}
                  {OrderStatusMap[event.nextStatus as OrderStatus]}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  操作人 #{event.actorId} · {dateLabel(event.createdAt)}
                </p>
                {event.expressNumber && (
                  <p className="mt-1 text-xs text-neutral-500">
                    {event.expressCompany} · {event.expressNumber}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
