import { getShopT } from "@/i18n/shop/server";
import { customerAfterSales } from "@/modules/after-sales/service";
import { eligibleAfterSaleKind } from "@/modules/after-sales/states";
import AfterSaleControl from "@/components/admin/after-sale-controls";
import type { Order } from "@/types/order";
export default async function AfterSales({ order }: { order: Order }) {
  const t = await getShopT();
  const list = await customerAfterSales(order.id);
  const eligible = eligibleAfterSaleKind(order.status, !!order.paymentTime);
  if (!eligible && !list.length) return null;
  return (
    <section className="border-primary mb-8 border-b pb-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg">{t("shop.afterSales")}</h3>
      </div>
      {!list.length && (
        <p className="text-sm text-[var(--color-text-muted)]">{t("shop.afterSalesHint")}</p>
      )}
      {list.map((r) => (
        <div key={r.id} className="rounded border border-[var(--color-border)] p-4 mb-3">
          <div className="flex items-center justify-between">
            <strong>
              {t(`order.afterSaleKind.${r.kind}`)} · ¥{r.amount}
            </strong>
            <span className="text-primary">{t(`order.afterSale.${r.state}`)}</span>
          </div>
          <p className="my-2 text-sm text-[var(--color-text-secondary)]">{r.reason}</p>
          {r.response && (
            <p className="text-sm text-[var(--color-text-muted)]">
              {t("shop.responseNote")}
              {r.response}
            </p>
          )}
          {r.expressNumber && (
            <p className="text-sm text-[var(--color-text-muted)]">
              {r.expressCompany} · {r.expressNumber}
            </p>
          )}
          {r.state === "requested" && <AfterSaleControl action="withdraw" id={r.id} />}
          {r.state === "return_required" && <AfterSaleControl action="ship-return" id={r.id} />}
          {r.state === "refund_pending" && (
            <p className="text-sm text-[var(--color-text-muted)]">{t("shop.waitingRefund")}</p>
          )}
        </div>
      ))}
    </section>
  );
}
