import { DetailReturnLink } from "@/components/ui/list-detail-flow";
import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, UserCircleIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import { readCustomer } from "@/modules/admin/customers";

import StatusButton from "../status-button";
import CustomerDetailRefresh from "./refresh-button";
import { readCustomerPresence } from "@/modules/admin/customer-presence";
import { CustomerPresenceProvider, PresenceBadge } from "../presence";
import BehaviorPanel from "../../behavior-panel";
import ProductThumbnail from "../../products/thumbnail";
import { dateLabel, money, OrderBadge } from "../../orders/presentation";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.customerDetailTitle"), robots: { index: false, follow: false } };
}
export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const t = await getAdminT();

  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <DetailReturnLink
          href="/admin/customers"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
        >
          <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
          {t("catalog.backCustomers")}
        </DetailReturnLink>
        <CustomerDetailRefresh />
      </div>
      <Suspense
        key={id}
        fallback={
          <div aria-busy="true" className="space-y-5">
            <header className={heroClass}>
              <span className="size-16 shrink-0 rounded-full bg-neutral-200 motion-safe:animate-pulse" />
              <div className="grid min-w-0 flex-1 gap-2">
                <Bar width="min(100%,200px)" height={32} />
                <Bar width="min(100%,150px)" height={20} />
              </div>
            </header>
            <section className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 font-semibold">{t("catalog.profile")}</h2>
              <div className={profileClass}>
                {(
                  [
                    "catalog.nickname",
                    "catalog.gender",
                    "catalog.registration",
                    "catalog.phone",
                    "catalog.email",
                  ] as const
                ).map((k) => (
                  <div key={k} className="grid gap-1 text-xs text-neutral-500">
                    {t(k)}
                    <Bar height={20} />
                  </div>
                ))}
              </div>
            </section>
          </div>
        }
      >
        <Details id={id} />
      </Suspense>
    </section>
  );
}
const heroClass = "flex flex-wrap items-center gap-4 rounded-2xl border admin-page-hero p-6";
const profileClass = "grid gap-5 text-sm sm:grid-cols-3";
async function Details({ id }: { id: string }) {
  const t = await getAdminT();
  const customer = await readCustomer(Number(id));
  if (!customer) notFound();
  const presence = customer.canManage ? await readCustomerPresence([customer.id]) : [];
  return (
    <>
      <header className={heroClass}>
        {customer.avatarUrl ? (
          <ProductThumbnail src={customer.avatarUrl} />
        ) : (
          <UserCircleIcon className="size-16 shrink-0 text-neutral-400" />
        )}
        <div>
          <h1 className="wrap-anywhere text-2xl font-semibold">
            {customer.name || t("catalog.noNickname")}
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            #{customer.id}
            {customer.phone ? ` · ${customer.phone}` : ""}
          </p>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-3">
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
            {customer.enabled === false ? t("catalog.disabled") : t("catalog.normal")}
          </span>
          {customer.canRevoke && customer.enabled && (
            <StatusButton
              id={customer.id}
              name={customer.name ?? t("catalog.noNickname")}
              enabled
              forceLogout
            />
          )}
          {customer.canChangeStatus && (
            <StatusButton
              key={String(customer.enabled)}
              id={customer.id}
              name={customer.name ?? t("catalog.noNickname")}
              enabled={customer.enabled !== false}
            />
          )}
        </div>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-4 font-semibold">{t("catalog.profile")}</h2>
        <dl className={profileClass}>
          <div>
            <dt className="text-xs text-neutral-500">{t("catalog.nickname")}</dt>
            <dd className="mt-1">{customer.name || t("catalog.notSet")}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">{t("catalog.gender")}</dt>
            <dd className="mt-1">
              {customer.gender === "male"
                ? t("catalog.male")
                : customer.gender === "female"
                  ? t("catalog.female")
                  : t("catalog.unknown")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">{t("catalog.registration")}</dt>
            <dd className="mt-1">{dateLabel(customer.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">{t("catalog.phone")}</dt>
            <dd className="mt-1">{customer.phone || t("catalog.notLinked")}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">{t("catalog.email")}</dt>
            <dd className="mt-1 break-all">
              {customer.email ||
                (customer.canManage ? t("catalog.notLinked") : t("catalog.noPermission"))}
            </dd>
          </div>
          <div>
            {customer.email && (
              <a
                href={"mailto:" + encodeURIComponent(customer.email).replace("%40", "@")}
                className="inline-flex items-center gap-2 rounded-lg border border-orange-200 px-3 py-2 text-sm text-[var(--action-text)] hover:bg-orange-50"
              >
                <EnvelopeIcon className="size-4" />
                {t("catalog.draftEmail")}
              </a>
            )}
          </div>
        </dl>
      </section>
      {customer.canManage && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("catalog.addresses")}</h2>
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
                      <span className="ms-1 rounded bg-neutral-100 px-2 py-0.5 text-xs">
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
            <p className="text-sm text-neutral-500">{t("catalog.noAddress")}</p>
          )}
        </section>
      )}
      <div className="grid grid-cols-3 gap-4">
        {[
          [t("catalog.totalSpend"), money(customer.summary.amount)],
          [t("catalog.paidOrders"), customer.summary.count],
          [t("catalog.purchasedUnits"), Number(customer.summary.quantity)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-5">
            <p className="text-sm text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white">
        <div className="flex justify-between border-b border-neutral-200 p-5">
          <h2 className="font-semibold">{t("catalog.recentOrders")}</h2>
          <Link
            href={"/admin/orders?customer=" + customer.id}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("catalog.allOrdersLink")}
          </Link>
        </div>
        <table className="w-full text-center tabular-nums">
          <thead className="bg-neutral-50 text-xs text-neutral-600">
            <tr>
              <th scope="col" className="p-4 text-start">
                {t("catalog.orderNumber")}
              </th>
              <th scope="col">{t("catalog.quantity")}</th>
              <th scope="col">{t("catalog.payable")}</th>
              <th scope="col">{t("common.status")}</th>
              <th scope="col">{t("catalog.orderTime")}</th>
            </tr>
          </thead>
          <tbody>
            {customer.recent.map((order) => (
              <tr
                key={order.id}
                className="border-t border-neutral-100 text-sm hover:bg-neutral-50"
              >
                <th scope="row" className="p-4 text-start font-medium">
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
          <p className="py-10 text-center text-sm text-neutral-500">{t("catalog.noOrders")}</p>
        )}
      </section>
      {customer.canManage && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("catalog.loginRecords")}</h2>
          <p className="mb-3 text-xs text-neutral-500">{t("catalog.loginNote")}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-start text-xs">
              <thead className="bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="p-3">{t("catalog.loginTime")}</th>
                  <th>{t("catalog.method")}</th>
                  <th>{t("catalog.sourceIp")}</th>
                  <th>{t("catalog.timezone")}</th>
                  <th>{t("catalog.device")}</th>
                </tr>
              </thead>
              <tbody>
                {customer.logins.map((log) => (
                  <tr key={log.id} className="border-t border-neutral-100">
                    <td className="p-3 whitespace-nowrap">{dateLabel(log.createdAt)}</td>
                    <td>
                      {log.method === "password"
                        ? t("catalog.password")
                        : log.method === "github"
                          ? "GitHub"
                          : log.method === "google"
                            ? "Google"
                            : log.method === "wechat"
                              ? "WeChat"
                              : log.method === "alipay"
                                ? "Alipay"
                                : log.method === "email"
                                  ? t("auth.email")
                                  : log.method === "qr-mobile"
                                    ? "QR"
                                    : log.method === "oauth-handoff"
                                      ? "OAuth"
                                      : t("catalog.sms")}
                    </td>
                    <td>{log.sourceIp || t("catalog.notProvided")}</td>
                    <td>{log.timezone || t("catalog.notProvided")}</td>
                    <td className="max-w-64 break-all p-2">
                      {log.userAgent || t("catalog.notProvided")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!customer.logins.length && (
            <p className="py-8 text-center text-sm text-neutral-500">
              {t("catalog.noLoginRecords")}
            </p>
          )}
        </section>
      )}
      {customer.canReadBehavior && <BehaviorPanel customer={customer.id} />}
      {customer.canManage && !!customer.statusHistory.length && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("catalog.statusHistory")}</h2>
          <ul className="space-y-3 text-sm">
            {customer.statusHistory.map((event) => (
              <li key={event.id} className="border-b border-neutral-100 pb-3">
                <p>
                  {event.action === "force_logout"
                    ? t("catalog.forceLogout")
                    : event.enabled
                      ? t("catalog.enable")
                      : t("catalog.disable")}{" "}
                  · {event.reason}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {t("catalog.actor")} #{event.actorId} · {dateLabel(event.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
