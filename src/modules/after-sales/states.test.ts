import { expect, it } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import { eligibleAfterSaleKind } from "./states";

it("paid unshipped orders offer refund only; paid shipped orders offer return/refund", () => {
  for (const status of [OrderStatus.PENDING_PACKING, OrderStatus.PENDING_SHIPPING])
    expect(eligibleAfterSaleKind(status, true)).toBe("refund");
  for (const status of [OrderStatus.PENDING_DELIVERY, OrderStatus.COMPLETED])
    expect(eligibleAfterSaleKind(status, true)).toBe("return_refund");
  for (const status of [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELED])
    expect(eligibleAfterSaleKind(status, true)).toBeNull();
  for (const status of Object.values(OrderStatus))
    expect(eligibleAfterSaleKind(status, false)).toBeNull();
});
