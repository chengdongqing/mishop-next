"use client";
import { useShopT } from "@/i18n/shop/client";

import Button, { ButtonLink } from "@/components/ui/button";
import shopDialog from "@/components/ui/shop-dialog";
import Space from "@/components/ui/space";
import toast from "@/components/ui/toast";
import { cancelOrder, hideBuyerOrder, receiveOrder } from "@/services/orders";
import { BuyerRefundButton } from "@/components/ui/buyer-refund-button";
import { localizeShopError } from "@/i18n/shop/errors";
import { OrderStatus } from "@/enums/order";
import { Order } from "@/types/order";

export default function ActionGroup({
  order,
  direction,
  detailHref,
}: {
  order: Order;
  detailHref?: string;
  direction?: "horizontal" | "vertical";
}) {
  const t = useShopT();
  const removable =
    direction === "vertical" &&
    !order.afterSaleActive &&
    [OrderStatus.COMPLETED, OrderStatus.CANCELED].includes(order.status);
  return (
    <Space direction={direction} size={10} wrap={direction !== "vertical"}>
      {direction === "vertical" && (
        <ButtonLink
          href={detailHref ?? `/orders/${order.id}`}
          scroll={false}
          outlined
          size={"small"}
          gray
        >
          {t("shop.orderDetail")}
        </ButtonLink>
      )}
      {order.status === "pending_payment" && (
        <ButtonLink
          href={`/orders/pay?id=${order.id}`}
          outlined
          size={"small"}
          prefetch={false}
          onNavigate={(event) => {
            // A checkout document must leave the retained order-detail layout.
            // Native navigation avoids capturing the static pay route as an order ID.
            event.preventDefault();
            window.location.assign(`/orders/pay?id=${order.id}`);
          }}
        >
          {t("shop.pay")}
        </ButtonLink>
      )}
      {order.status === "completed" && !order.isReviewed && (
        <ButtonLink
          href={`/orders/reviews/${order.id}`}
          scroll={direction === "vertical" ? false : undefined}
          outlined
          size={"small"}
        >
          {t("shop.reviews")}
        </ButtonLink>
      )}
      {order.status === "pending_delivery" && (
        <Button
          size="small"
          onClick={() =>
            shopDialog.confirm(t("shop.confirmReceivePrompt"), {
              async onOk() {
                if (await receiveOrder(order.id)) toast.success(t("shop.received"));
                else toast.info(t("shop.orderChanged"));
              },
            })
          }
        >
          {t("shop.confirmReceive")}
        </Button>
      )}
      <BuyerRefundButton
        orderId={order.id}
        status={order.status}
        paid={Boolean(order.paymentTime)}
        hasActive={Boolean(order.afterSaleActive)}
      />
      {order.status === "pending_payment" && (
        <Button
          outlined
          gray
          size={"small"}
          onClick={() => {
            shopDialog.confirm(t("shop.confirmCancel"), {
              async onOk() {
                if (!(await cancelOrder(order.id))) {
                  toast.info(t("shop.orderChanged2"));
                  return;
                }
                toast.success(t("shop.canceled"));
              },
            });
          }}
        >
          {t("shop.cancelOrder")}
        </Button>
      )}
      {removable && (
        <Button
          outlined
          gray
          size="small"
          onClick={() => {
            shopDialog.confirm(t("shop.confirmDeleteOrder"), {
              okText: t("shop.deleteOrder"),
              async onOk() {
                const result = await hideBuyerOrder(order.id);
                if (result.ok) toast.success(t("shop.orderDeleted"));
                else toast.warning(localizeShopError(t, result.error));
              },
            });
          }}
        >
          {t("shop.deleteOrder")}
        </Button>
      )}
    </Space>
  );
}
