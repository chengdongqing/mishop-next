import { expect, it } from "vite-plus/test";
import { hasCompleteRecipient, orderRecipient } from "./order-recipient";

const input = {
  recipientName: "Test recipient",
  recipientPhone: "13800000001",
  recipientAddress: "Example Road 1",
};

it("only authorized fulfillment roles receive complete order snapshot", () => {
  const denied = orderRecipient(input, { canFulfillOrders: false, canShipOrders: false });
  expect(denied).toEqual({ recipientPhone: "138****0001", recipient: null });
  expect(JSON.stringify(denied)).not.toContain(input.recipientName);
  expect(JSON.stringify(denied)).not.toContain(input.recipientAddress);
  expect(JSON.stringify(denied)).not.toContain(input.recipientPhone);
  for (const grant of [
    { canFulfillOrders: true, canShipOrders: false },
    { canFulfillOrders: false, canShipOrders: true },
  ]) {
    expect(orderRecipient(input, grant).recipient).toEqual({
      name: input.recipientName,
      phone: input.recipientPhone,
      address: input.recipientAddress,
      complete: true,
    });
  }
});

it("rejects incomplete or blank recipient snapshots", () => {
  expect(hasCompleteRecipient(input)).toBe(true);
  for (const key of ["recipientName", "recipientPhone", "recipientAddress"] as const) {
    expect(hasCompleteRecipient({ ...input, [key]: "   " })).toBe(false);
    expect(hasCompleteRecipient({ ...input, [key]: null })).toBe(false);
  }
});
