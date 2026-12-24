"use client";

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
  return (
    <Space direction={direction} size={10}>
      {direction === "vertical" && (
        <ButtonLink href={`/orders/${order.id}`} outlined size={"small"} gray>
          订单详情
        </ButtonLink>
      )}
      {order.status === "pending_payment" && (
        <ButtonLink href={`/orders/pay?id=${order.id}`} outlined size={"small"}>
          去付款
        </ButtonLink>
      )}
      {order.status === "completed" && !order.isReviewed && (
        <ButtonLink href={`/orders/reviews/${order.id}`} outlined size={"small"}>
          评价晒单
        </ButtonLink>
      )}
      {order.status === "pending_delivery" && (
        <Button
          size="small"
          onClick={() =>
            popup.confirm("确认已收到全部商品？", {
              async onOk() {
                if (await receiveOrder(order.id)) toast.success("已确认收货");
                else toast.info("订单状态已变化，请刷新核对");
              },
            })
          }
        >
          确认收货
        </Button>
      )}
      {order.status === "pending_payment" && (
        <Button
          outlined
          gray
          size={"small"}
          onClick={() => {
            popup.confirm("确定取消订单吗？", {
              async onOk() {
                if (!(await cancelOrder(order.id))) {
                  toast.info("订单状态已变更，请刷新查看");
                  return;
                }
                toast.success("订单已取消");
              },
            });
          }}
        >
          取消订单
        </Button>
      )}
    </Space>
  );
}
