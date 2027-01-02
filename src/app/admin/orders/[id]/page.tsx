import { DetailReturnLink } from "return-kit";
import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { currentUserId } from "@/modules/auth/session";
import { listOrderPrintFiles } from "@/modules/customization/order-print-downloads";
import {
  isManualNativeOrderLine,
  isLocalTestNativeOrderLine,
} from "@/modules/customization/manual-order-line";
import PrintButton from "./print-button";
import { printFailureMessage } from "@/modules/customization/order-print-errors";
import { headers } from "next/headers";
import { localTestPrintRead, paidPrintStatus } from "@/modules/customization/order-print-policy";
import {
  parseNativeLocalTest,
  localTestPrintEligible,
} from "@/modules/customization/native-local-test";
import { effectPreviewUrls } from "@/modules/customization/effect-preview-repository";
import { readFlashOrderInfo } from "@/modules/flash-sale/read";
import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { mayProcessOrder } from "@/modules/admin/orders";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { readAdminOrder } from "@/modules/admin/orders";
import { OrderStatus } from "@/enums/order";
import { getLocale } from "next-intl/server";
import ProductThumbnail from "../../products/thumbnail";
import { OrderBadge, dateLabel, money } from "../presentation";
import { afterSaleRequests } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { activeStates, eligibleAfterSaleKind } from "@/modules/after-sales/states";
import FulfillmentButton from "../fulfillment-button";
import OrderCustomizationDetails from "./customization-details";
import OrderTimeline from "./order-timeline";
import RecipientCard from "./recipient-card";
import AdminAfterSaleButton from "./after-sale-button";
import { getAdminT } from "@/i18n/admin/server";

export async function generateMetadata() {
  const t = await getAdminT();
  return {
    title: `${t("order.detail")} · ${t("order.adminMeta")}`,
    robots: { index: false, follow: false },
  };
}
export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getAdminT();
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return (
    <section className="min-w-0 space-y-5">
      <DetailReturnLink
        href="/admin/orders"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4 rtl:rotate-180" />
        {t("order.back")}
      </DetailReturnLink>
      <Suspense
        key={id}
        fallback={
          <div aria-busy="true" className="space-y-5">
            <header className={heroClass}>
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-xs text-neutral-500">{t("order.detail")}</p>
                <Bar width="min(100%,260px)" height={32} />
                <div className="mt-2 flex items-center gap-2 text-sm text-neutral-500">
                  {t("order.created")}
                  <Bar width="140px" />
                </div>
              </div>
              <Bar width="68px" height={24} />
            </header>
            <div className="grid gap-4 md:grid-cols-2">
              {(["order.trade", "order.customerPayment"] as const).map((k, i) => (
                <section key={k} className="rounded-xl border border-neutral-200 bg-white p-5">
                  <h2 className="mb-4 font-semibold">{t(k)}</h2>
                  {i === 0 ? (
                    <>
                      <Bar width="110px" height={32} />
                      <div className="mt-4 grid gap-2">
                        {(
                          ["order.productsAmount", "order.shippingFee", "order.discount"] as const
                        ).map((label) => (
                          <div
                            key={label}
                            className="flex items-center justify-between text-sm text-neutral-600"
                          >
                            {t(label)}
                            <Bar width="65px" />
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="grid gap-3">
                      {(["order.buyer", "order.paymentTime"] as const).map((label) => (
                        <div key={label} className="text-xs text-neutral-500">
                          {t(label)}
                          <Bar height={20} />
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </div>
        }
      >
        <Details id={id} />
      </Suspense>
    </section>
  );
}
const heroClass = "flex items-start justify-between gap-4 rounded-2xl border admin-page-hero p-6";
async function Details({ id }: { id: string }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const order = await readAdminOrder(Number(id));
  if (!order) notFound();
  const readerId = await currentUserId();
  const effectUrls =
    readerId && order.operations.canPack
      ? await effectPreviewUrls("admin", readerId, order.items, order.id)
      : new Map<number, string>();
  const request = await headers();
  const simulationPrint = !!order.simulatedPayment && localTestPrintRead(request);
  const manualItems = new Set(
    order.items
      .filter(
        (item) =>
          isManualNativeOrderLine(item.lineKey, item.customization, item.productId, item.skuId) ||
          (simulationPrint &&
            isLocalTestNativeOrderLine(
              item.lineKey,
              item.customization,
              item.productId,
              item.skuId,
            )),
      )
      .map((item) => item.id),
  );
  const printResult =
    readerId && order.operations.canPack && manualItems.size
      ? await listOrderPrintFiles(readerId, order.id, request)
          .then((rows) => ({ rows, unavailable: false }))
          .catch(() => ({ rows: [], unavailable: true }))
      : { rows: [], unavailable: false };
  const printRows = printResult.rows;
  const flash = await readFlashOrderInfo(getDatabase(), order.id);
  const sales = await getDatabase()
    .select({ id: afterSaleRequests.id, state: afterSaleRequests.state })
    .from(afterSaleRequests)
    .where(eq(afterSaleRequests.orderId, order.id))
    .orderBy(desc(afterSaleRequests.id));
  const blocked = sales.some((r) => activeStates.includes(r.state));
  const afterSaleKind = eligibleAfterSaleKind(order.status, Boolean(order.paymentTime));
  const canShip = order.status !== OrderStatus.PENDING_SHIPPING || order.recipient?.complete;
  const timeline = [
    [t("order.timeline.created"), order.createdAt],
    [t("order.timeline.paid"), order.events?.paymentAt ?? order.paymentTime],
    [t("order.timeline.packed"), order.events?.packingAt],
    [t("order.timeline.shipped"), order.events?.shippedAt],
    [t("order.timeline.completed"), order.events?.completedAt],
    [t("order.timeline.canceled"), order.events?.canceledAt],
    [t("order.timeline.refunded"), order.events?.refundedAt],
  ] as const;
  return (
    <>
      <header className={heroClass}>
        <div>
          <p className="mb-2 text-xs text-neutral-500">{t("order.detail")}</p>
          <h1 className="break-all text-2xl font-semibold">{order.number}</h1>
          <p className="mt-2 text-sm text-neutral-500">
            {t("order.created")} {dateLabel(order.createdAt, locale)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <OrderBadge status={order.status} label={t(`order.status.${order.status}`)} />
          {!!order.simulatedPayment && (
            <span className="text-xs text-[var(--action-text)]">
              {t("order.payment.state.simulated")}
            </span>
          )}
          {(order.localCustomizationTest || order.simulatedPayment) && (
            <span className="text-xs text-[var(--action-text)]" role="status">
              {t("order.simulationBadge")}
            </span>
          )}
          {!blocked &&
            (order.status === OrderStatus.PENDING_PAYMENT ||
              (!order.localCustomizationTest && !order.simulatedPayment) ||
              (order.simulatedPayment && order.simulationAllowed)) &&
            canShip &&
            mayProcessOrder(order.operations, order.status) &&
            (order.paymentTime || order.status === OrderStatus.PENDING_PAYMENT) && (
              <FulfillmentButton
                key={order.status}
                id={order.id}
                number={order.number}
                status={order.status}
                simulation={!!order.simulatedPayment}
              />
            )}
        </div>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("order.trade")}</h2>
          <p className="mb-4 text-2xl font-semibold text-[var(--action-text)]">
            {money(order.amount)}
          </p>
          {flash.map((promotion) => (
            <p
              key={promotion.skuId}
              className="mb-3 flex flex-wrap items-center gap-2 text-sm text-primary"
            >
              <span>{promotion.title}</span>
              <strong>{money(promotion.price)}</strong>
              <del className="text-[var(--color-text-muted)]">{money(promotion.ordinaryPrice)}</del>
              <span>×{promotion.quantity}</span>
            </p>
          ))}
          <dl className="space-y-2 text-sm text-neutral-600">
            <div className="flex justify-between">
              <dt>{t("order.productsAmount")}</dt>
              <dd>{money(order.productsAmount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t("order.shippingFee")}</dt>
              <dd>{money(order.shippingFee)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>{t("order.discount")}</dt>
              <dd>{money(order.discountAmount)}</dd>
            </div>
          </dl>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("order.customerPayment")}</h2>
          <dl className="space-y-3 text-sm text-neutral-600">
            <div>
              <dt className="text-xs text-neutral-500">{t("order.buyer")}</dt>
              <dd>
                {order.userName ?? t("order.anonymous")} · #{order.userId}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("order.paymentTime")}</dt>
              <dd>
                {order.paymentMethod ? t(`order.payment.${order.paymentMethod}`) : "—"} ·{" "}
                {dateLabel(order.paymentTime, locale)}
              </dd>
            </div>
            {order.entitledPayment && (
              <div className="border-t border-neutral-200 pt-3 space-y-2">
                <dt className="text-xs text-neutral-500">{t("order.payment.verifiedStatus")}</dt>
                <dd>
                  {order.paymentLedger
                    ? t(
                        `order.payment.state.${order.paymentLedger.state}` as Parameters<
                          typeof t
                        >[0],
                      )
                    : order.paymentTime
                      ? t("order.payment.historical")
                      : "—"}
                </dd>
                {order.paymentLedger && (
                  <>
                    <dt className="text-xs text-neutral-500">
                      {t("order.payment.providerReference")}
                    </dt>
                    <dd className="break-all">
                      {order.paymentLedger.providerTransactionId ?? "—"}
                    </dd>
                    <dt className="text-xs text-neutral-500">
                      {t("order.payment.merchantReference")}
                    </dt>
                    <dd className="break-all">{order.paymentLedger.merchantTradeNo}</dd>
                    <dt className="text-xs text-neutral-500">
                      {t("order.payment.verifiedAmount")}
                    </dt>
                    <dd>
                      {order.paymentLedger.amount} {order.paymentLedger.currency}
                    </dd>
                    {order.paymentLedger.refundState && (
                      <>
                        <dt className="text-xs text-neutral-500">{t("order.refund.check")}</dt>
                        <dd>
                          {t(
                            `order.refund.state.${order.paymentLedger.refundState}` as Parameters<
                              typeof t
                            >[0],
                          )}{" "}
                          · <span className="break-all">{order.paymentLedger.refundReference}</span>
                        </dd>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </dl>
        </section>
        <RecipientCard recipient={order.recipient} recipientPhone={order.recipientPhone} t={t} />
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("order.delivery")}</h2>
          <dl className="space-y-3 text-sm text-neutral-600">
            <div>
              <dt className="text-xs text-neutral-500">{t("order.carrier")}</dt>
              <dd>
                {order.expressCompany === "SIMULATED"
                  ? t("order.simulatedCarrier")
                  : order.expressCompany || t("order.noTracking")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">{t("order.tracking")}</dt>
              <dd className="break-all">{order.expressNumber || "—"}</dd>
            </div>
          </dl>
        </section>
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{t("order.afterSales")}</h2>
            <p className="mt-2 text-sm text-neutral-600">
              {sales.length ? t(`order.afterSale.${sales[0].state}`) : t("order.noAfterSales")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {order.canAccessReturns && sales.length > 0 && (
              <Link
                href={`/admin/after-sales?orderId=${order.id}`}
                className="text-sm text-[var(--action-text)] hover:underline"
              >
                {t("order.viewAfterSales")}
              </Link>
            )}
            {order.canReviewReturns &&
              (!order.simulatedPayment || order.simulationAllowed) &&
              !blocked &&
              afterSaleKind && <AdminAfterSaleButton orderId={order.id} kind={afterSaleKind} />}
          </div>
        </div>
        {blocked && (
          <p className="mt-3 rounded-lg bg-orange-50 p-3 text-sm text-orange-800">
            {t("order.activeAfterSale")}
          </p>
        )}
      </section>
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-200 p-5 font-semibold">
          {t("order.itemDetails")} · {order.quantity} {t("order.itemsUnit")}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-center tabular-nums">
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th className="px-5 py-3 text-start">{t("order.productSpec")}</th>
                <th>{t("order.price")}</th>
                <th>{t("order.quantity")}</th>
                <th>{t("order.subtotal")}</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-t border-neutral-100 text-sm">
                  <th scope="row" className="p-4 text-start font-normal">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail src={item.pictureUrl} />
                      <div>
                        <p className="font-semibold">{item.productName}</p>
                        <p className="text-xs text-neutral-500">{item.skuName}</p>
                        {orderSkuAttributes(item.skuAttributes) && (
                          <p className="text-xs text-neutral-500">
                            {orderSkuAttributes(item.skuAttributes)}
                          </p>
                        )}
                        <OrderCustomizationDetails
                          customizationEffectPreviewUrl={effectUrls.get(item.id)}
                          customization={item.customization}
                          lineKey={item.lineKey}
                          orderId={order.id}
                          canDownloadOriginals={order.operations.canPack}
                          quantity={item.quantity}
                          locale={locale}
                          t={t}
                        />
                        {order.operations.canPack && manualItems.has(item.id) && (
                          <div className="mt-2 space-y-1 text-xs">
                            {printRows
                              .filter((file) => file.order_item_id === item.id)
                              .map((file, index, files) =>
                                file.print_area_id ? (
                                  <div
                                    key={file.print_area_id}
                                    className="flex flex-wrap items-center gap-1"
                                  >
                                    <a
                                      className="text-primary underline"
                                      href={`/api/admin/orders/${order.id}/print-files/${item.id}/${file.print_area_id}`}
                                    >
                                      {t("order.downloadPrintFile")} · {file.width_px} ×{" "}
                                      {file.height_px} · {file.dpi} DPI
                                    </a>
                                    {simulationPrint &&
                                      !!order.paymentTime &&
                                      paidPrintStatus(order.status) &&
                                      file.test_only &&
                                      file.status === "outputs_reported" &&
                                      index === files.length - 1 && (
                                        <PrintButton
                                          orderId={order.id}
                                          itemId={item.id}
                                          regenerate
                                        />
                                      )}
                                  </div>
                                ) : file.status !== "failed" ? (
                                  <p role="status" key={file.status}>
                                    {t("order.printFilesRunning")}
                                  </p>
                                ) : null,
                              )}
                            {printRows.some(
                              (file) =>
                                file.order_item_id === item.id &&
                                file.print_area_id &&
                                (file.quality_source || file.quality_aspect),
                            ) && (
                              <p className="text-amber-600">
                                {(
                                  [
                                    [
                                      printRows.some(
                                        (file) =>
                                          file.order_item_id === item.id && file.quality_source,
                                      ),
                                      "order.printQualitySource",
                                    ],
                                    [
                                      printRows.some(
                                        (file) =>
                                          file.order_item_id === item.id && file.quality_aspect,
                                      ),
                                      "order.printQualityAspect",
                                    ],
                                  ] as const
                                )
                                  .filter(([show]) => show)
                                  .map(([, key]) => t(key))
                                  .join(" · ")}
                              </p>
                            )}
                            {printResult.unavailable ? (
                              <p role="status">{t("order.printError.read")}</p>
                            ) : simulationPrint &&
                              parseNativeLocalTest(item.customization?.production?.localTest)
                                ?.printStatus === "blocked" &&
                              !localTestPrintEligible(item.customization?.production?.localTest) ? (
                              <p>
                                {printFailureMessage(
                                  String(
                                    (
                                      item.customization?.production?.localTest as {
                                        reason?: string;
                                      }
                                    )?.reason ?? "",
                                  ),
                                  t,
                                )}
                              </p>
                            ) : item.customization?.production?.profile === null ? (
                              <p>{t("order.printProfileMissing")}</p>
                            ) : typeof item.customization?.production?.manualPrintIssue ===
                                "string" &&
                              item.customization.production.manualPrintIssue !==
                                "source_resolution" ? (
                              <p>
                                {printFailureMessage(
                                  item.customization.production.manualPrintIssue,
                                  t,
                                )}
                              </p>
                            ) : !!order.paymentTime &&
                              paidPrintStatus(order.status) &&
                              !printRows.some(
                                (file) =>
                                  file.order_item_id === item.id && file.status !== "failed",
                              ) ? (
                              <PrintButton
                                orderId={order.id}
                                itemId={item.id}
                                initialFailure={
                                  printRows.find(
                                    (file) =>
                                      file.order_item_id === item.id && file.status === "failed",
                                  )?.failure_code
                                }
                              />
                            ) : printRows.find(
                                (file) =>
                                  file.order_item_id === item.id && file.status === "failed",
                              ) ? (
                              <p role="status">
                                {printFailureMessage(
                                  printRows.find(
                                    (file) =>
                                      file.order_item_id === item.id && file.status === "failed",
                                  )?.failure_code,
                                  t,
                                )}
                              </p>
                            ) : null}
                          </div>
                        )}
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
          <p className="p-5 text-center text-sm text-neutral-500">{t("order.noItems")}</p>
        )}
      </section>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-5 font-semibold">{t("order.progress")}</h2>
        <OrderTimeline events={timeline} label={t("order.timeline.label")} locale={locale} />
      </section>
      {!!order.audit.length && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">{t("order.audit")}</h2>
          <ul className="space-y-3 text-sm">
            {order.audit.map((event) => (
              <li key={event.id} className="border-b border-neutral-100 pb-3 last:border-none">
                <p>
                  {t(`order.status.${event.previousStatus as OrderStatus}`)} →{" "}
                  {t(`order.status.${event.nextStatus as OrderStatus}`)}
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {t("order.actor")} #{event.actorId} · {dateLabel(event.createdAt, locale)}
                </p>
                {event.expressNumber && (
                  <p className="mt-1 text-xs text-neutral-500">
                    {event.expressCompany === "SIMULATED"
                      ? t("order.simulatedCarrier")
                      : event.expressCompany}{" "}
                    · {event.expressNumber}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
