import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, UserCircleIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import { readCustomer } from "@/modules/admin/customers";
import { displayGender } from "@/enums/user";
import StatusButton from "../status-button";
import CustomerDetailRefresh from "./refresh-button";
import { readCustomerPresence } from "@/modules/admin/customer-presence";
import { CustomerPresenceProvider, PresenceBadge } from "../presence";
import BehaviorPanel from "../../behavior-panel";
import ProductThumbnail from "../../products/thumbnail";
import { dateLabel, money, OrderBadge } from "../../orders/presentation";
export const metadata = { title: "客户详情 · 商城管理", robots: { index: false, follow: false } };
export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const customer = await readCustomer(Number(id));
  if (!customer) notFound();
  const presence = customer.canManage ? await readCustomerPresence([customer.id]) : [];
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
        >
          <ArrowLeftIcon className="size-4" />
          返回客户管理
        </Link>
        <CustomerDetailRefresh />
      </div>
      <header className="flex items-center gap-4 rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        {customer.avatarUrl ? (
          <ProductThumbnail src={customer.avatarUrl} />
        ) : (
          <UserCircleIcon className="size-16 shrink-0 text-neutral-400" />
        )}
        <div>
          <h1 className="text-2xl font-semibold">{customer.name || "未设置昵称"}</h1>
          <p className="mt-2 text-sm text-neutral-500">
            #{customer.id} · {customer.phone} · 注册于 {dateLabel(customer.createdAt)}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {customer.canManage && (
            <CustomerPresenceProvider key={customer.id} ids={[customer.id]} initial={presence}>
              <PresenceBadge id={customer.id} />
            </CustomerPresenceProvider>
          )}
          <span
            className={
              "rounded-full px-3 py-1 text-xs font-medium " +
              (customer.enabled === false
                ? "bg-red-100 text-red-800"
                : "bg-emerald-100 text-emerald-800")
            }
          >
            {customer.enabled === false ? "已禁用" : "正常"}
          </span>
          {customer.canRevoke && customer.enabled && (
            <StatusButton
              id={customer.id}
              name={customer.name ?? "未设置昵称"}
              enabled
              forceLogout
            />
          )}
          {customer.canChangeStatus && (
            <StatusButton
              key={String(customer.enabled)}
              id={customer.id}
              name={customer.name ?? "未设置昵称"}
              enabled={customer.enabled !== false}
            />
          )}
        </div>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-4 font-semibold">客户档案</h2>
        <dl className="grid grid-cols-3 gap-5 text-sm">
          <div>
            <dt className="text-xs text-neutral-500">客户昵称</dt>
            <dd className="mt-1">{customer.name || "未设置"}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">性别</dt>
            <dd className="mt-1">{displayGender(customer.gender)}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">注册时间</dt>
            <dd className="mt-1">{dateLabel(customer.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">手机号</dt>
            <dd className="mt-1">{customer.phone || "未绑定"}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">邮箱</dt>
            <dd className="mt-1 break-all">
              {customer.email || (customer.canManage ? "未绑定" : "无查看权限")}
            </dd>
          </div>
          <div>
            {customer.email && (
              <a
                href={"mailto:" + encodeURIComponent(customer.email).replace("%40", "@")}
                className="inline-flex items-center gap-2 rounded-lg border border-orange-200 px-3 py-2 text-sm text-[#ae4200] hover:bg-orange-50"
              >
                <EnvelopeIcon className="size-4" />
                撰写邮件
              </a>
            )}
          </div>
        </dl>
      </section>
      {customer.canManage && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">收货地址</h2>
          {customer.addresses.length ? (
            <div className="grid grid-cols-2 gap-3">
              {customer.addresses.map((address) => (
                <article
                  key={address.id}
                  className="rounded-lg border border-neutral-200 p-4 text-sm"
                >
                  <p className="font-medium">
                    {address.recipientName} · {address.recipientPhone}{" "}
                    {address.label && (
                      <span className="ml-1 rounded bg-neutral-100 px-2 py-0.5 text-xs">
                        {address.label}
                      </span>
                    )}
                  </p>
                  <p className="mt-2 text-neutral-600">
                    {address.city?.map((city) => city.name).join(" ")} {address.address}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-500">暂无收货地址</p>
          )}
        </section>
      )}

      <div className="grid grid-cols-3 gap-4">
        {[
          ["累计消费", money(customer.summary.amount)],
          ["成交订单", customer.summary.count],
          ["成交件数", Number(customer.summary.quantity)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-5">
            <p className="text-sm text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white">
        <div className="flex justify-between border-b border-neutral-200 p-5">
          <h2 className="font-semibold">最近订单</h2>
          <Link
            href={"/admin/orders?customer=" + customer.id}
            className="text-sm font-medium text-primary hover:underline"
          >
            全部订单 →
          </Link>
        </div>
        <table className="w-full text-center tabular-nums">
          <thead className="bg-neutral-50 text-xs text-neutral-600">
            <tr>
              <th scope="col" className="p-4 text-left">
                订单编号
              </th>
              <th scope="col">件数</th>
              <th scope="col">应付金额</th>
              <th scope="col">状态</th>
              <th scope="col">下单时间</th>
            </tr>
          </thead>
          <tbody>
            {customer.recent.map((order) => (
              <tr
                key={order.id}
                className="border-t border-neutral-100 text-sm hover:bg-neutral-50"
              >
                <th scope="row" className="p-4 text-left font-medium">
                  <Link href={"/admin/orders/" + order.id} className="hover:text-primary">
                    {order.number}
                  </Link>
                </th>
                <td>{order.quantity}</td>
                <td>{money(order.amount)}</td>
                <td>
                  <OrderBadge status={order.status} />
                </td>
                <td className="text-xs text-neutral-500">{dateLabel(order.time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!customer.recent.length && (
          <p className="py-10 text-center text-sm text-neutral-500">该客户暂无订单</p>
        )}
      </section>
      {customer.canManage && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">最近登录记录</h2>
          <p className="mb-3 text-xs text-neutral-500">
            仅记录功能启用后的成功认证。IP 来自代理请求头，未验证地理位置；时区由客户端报告。
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="p-3">登录时间</th>
                  <th>方式</th>
                  <th>来源 IP</th>
                  <th>客户端时区</th>
                  <th>浏览器 / 设备</th>
                </tr>
              </thead>
              <tbody>
                {customer.logins.map((log) => (
                  <tr key={log.id} className="border-t border-neutral-100">
                    <td className="p-3 whitespace-nowrap">{dateLabel(log.createdAt)}</td>
                    <td>{log.method === "password" ? "密码" : "短信"}</td>
                    <td>{log.sourceIp || "未提供"}</td>
                    <td>{log.timezone || "未提供"}</td>
                    <td className="max-w-64 break-all p-2">{log.userAgent || "未提供"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!customer.logins.length && (
            <p className="py-8 text-center text-sm text-neutral-500">暂无登录记录</p>
          )}
        </section>
      )}
      {customer.canReadBehavior && <BehaviorPanel customer={customer.id} />}
      {customer.canManage && !!customer.statusHistory.length && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">账号状态变更记录</h2>
          <ul className="space-y-3 text-sm">
            {customer.statusHistory.map((event) => (
              <li key={event.id} className="border-b border-neutral-100 pb-3">
                <p>
                  {event.action === "force_logout" ? "强制下线" : event.enabled ? "启用" : "禁用"} ·{" "}
                  {event.reason}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  操作人 #{event.actorId} · {dateLabel(event.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
