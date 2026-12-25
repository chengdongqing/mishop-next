"use client";
import { useShopT } from "@/i18n/shop/client";

import Button, { ButtonLink } from "@/components/ui/button";
import popup from "@/components/ui/popup";
import Space from "@/components/ui/space";
import toast from "@/components/ui/toast";
import { cancelOrder, receiveOrder } from "@/services/orders";
import { Order } from "@/types/order";

export default function ActionGroup({
  order,
  direction,
}: {
  order: Order;
  direction?: "horizontal" | "vertical";
}) {
  const t = useShopT();
  return (
    <Space direction={direction} size={10}>
      {direction === "vertical" && (
        <ButtonLink href={`/orders/${order.id}`} outlined size={"small"} gray>
          {t("shop.orderDetail")}
        </ButtonLink>
      )}
      {order.status === "pending_payment" && (
        <ButtonLink href={`/orders/pay?id=${order.id}`} outlined size={"small"}>
          {t("shop.pay")}
        </ButtonLink>
      )}
      {order.status === "completed" && !order.isReviewed && (
        <ButtonLink href={`/orders/reviews/${order.id}`} outlined size={"small"}>
          {t("shop.reviews")}
        </ButtonLink>
      )}
      {order.status === "pending_delivery" && (
        <Button
          size="small"
          onClick={() =>
            popup.confirm(t("shop.confirmReceivePrompt"), {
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
      {order.status === "pending_payment" && (
        <Button
          outlined
          gray
          size={"small"}
          onClick={() => {
            popup.confirm(t("shop.confirmCancel"), {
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
    </Space>
  );
}
