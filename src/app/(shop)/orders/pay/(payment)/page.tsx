import { getShopT } from "@/i18n/shop/server";
import MiniHeader from "@/components/layout/mini-header";
import { OrderStatus } from "@/enums/order";
import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { findOrder } from "@/services/orders";
import { notFound, redirect } from "next/navigation";
import OrderDetails from "../order-details";
import PaymentMethods from "../payment-methods";
import { availablePaymentProviders } from "@/modules/payments/adapters";
import { localPaymentSimulationEnabled } from "@/modules/payments/simulation";

export default async function OrderPayPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  if (!id || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    notFound();
  }

  // 查询订单详情
  const order = await findOrder(Number(id));

  // 是否是待支付状态
  if (order.status !== OrderStatus.PENDING_PAYMENT) {
    redirect("/orders");
  }

  const t = await getShopT();
  return (
    <>
      <MiniHeader title={t("shop.payOrder")} />
      <div className={"bg-[var(--color-bg-secondary)] py-8 sm:py-10"}>
        <div className="w-primary space-y-5">
          <OrderDetails order={order} timeout={paymentTimeoutMinutes()} />
          <PaymentMethods
            id={Number(id)}
            providers={availablePaymentProviders()}
            simulationEnabled={localPaymentSimulationEnabled()}
          />
        </div>
      </div>
    </>
  );
}
