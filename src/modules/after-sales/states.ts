import { OrderStatus } from "@/enums/order";
export const afterSaleLabels = {
  requested: "待审核",
  return_required: "待寄回",
  return_sent: "待收退货",
  refund_pending: "待退款",
  rejected: "已驳回",
  withdrawn: "已撤回",
  refunded: "已退款",
} as const;
export type AfterSaleState = keyof typeof afterSaleLabels;
export const activeStates: AfterSaleState[] = [
  "requested",
  "return_required",
  "return_sent",
  "refund_pending",
];
export const afterSaleKind = { refund: "仅退款", return_refund: "退货退款" } as const;

// Paid, unshipped orders are refund-only; shipped orders require a return.
export function eligibleAfterSaleKind(
  status: OrderStatus,
  paid: boolean,
): keyof typeof afterSaleKind | null {
  if (!paid) return null;
  switch (status) {
    case OrderStatus.PENDING_PACKING:
    case OrderStatus.PENDING_SHIPPING:
      return "refund";
    case OrderStatus.PENDING_DELIVERY:
    case OrderStatus.COMPLETED:
      return "return_refund";
    default:
      return null;
  }
}
