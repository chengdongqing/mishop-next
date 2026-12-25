import { getShopT } from "@/i18n/shop/server";
import { customerAfterSales } from "@/modules/after-sales/service";
import { activeStates } from "@/modules/after-sales/states";
import AfterSaleControl from "@/components/admin/after-sale-controls";
import { OrderStatus } from "@/enums/order";
import type { Order } from "@/types/order";
export default async function AfterSales({ order }: { order: Order }) {
  const t = await getShopT();
  const list = await customerAfterSales(order.id);
  const eligible =
    !!order.paymentTime &&
    ![OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELED, OrderStatus.REFUNDED].includes(
      order.status,
    );
  if (!eligible && !list.length) return null;
  const hasActive = list.some((r) => activeStates.includes(r.state));
  return (
    <section className="border-primary mb-8 border-b pb-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg">{t("shop.afterSales")}</h3>
        {eligible && !hasActive && <AfterSaleControl action="request" id={order.id} />}
      </div>
      {!list.length && <p className="text-sm text-neutral-500">{t("shop.afterSalesHint")}</p>}
      {list.map((r) => (
        <div key={r.id} className="rounded border border-neutral-200 p-4 mb-3">
          <div className="flex items-center justify-between">
            <strong>
              {t(`order.afterSaleKind.${r.kind}`)} · ¥{r.amount}
            </strong>
            <span className="text-primary">{t(`order.afterSale.${r.state}`)}</span>
          </div>
          <p className="my-2 text-sm text-neutral-600">{r.reason}</p>
          {r.response && (
            <p className="text-sm text-neutral-500">
              {t("shop.responseNote")}
              {r.response}
            </p>
          )}
          {r.expressNumber && (
            <p className="text-sm text-neutral-500">
              {r.expressCompany} · {r.expressNumber}
            </p>
          )}
          {r.state === "requested" && <AfterSaleControl action="withdraw" id={r.id} />}
          {r.state === "return_required" && <AfterSaleControl action="ship-return" id={r.id} />}
          {r.state === "refund_pending" && (
            <p className="text-sm text-neutral-500">{t("shop.waitingRefund")}</p>
          )}
        </div>
      ))}
    </section>
  );
}
