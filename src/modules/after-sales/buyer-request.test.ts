import { beforeEach, expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import { requestAfterSale } from "./service";
import { afterSaleEvents, afterSaleRequests, orders } from "@/lib/schema";
const mocks = vi.hoisted(() => {
  const rows: unknown[][] = [];
  const lock = vi.fn(async () => rows.shift() ?? []);
  const values = vi.fn((_value: unknown) => ({ $returningId: async () => [{ id: 101 }] }));
  const set = vi.fn((_value: unknown) => ({ where: async () => [{ affectedRows: 1 }] }));
  const tx = {
    select: vi.fn((fields: Record<string, unknown>) => ({
      from: () => ({
        where: () => ({
          for: "enabled" in fields ? async () => [{ enabled: true }] : lock,
          limit: () => ({ for: lock }),
        }),
      }),
    })),
    insert: vi.fn(() => ({ values })),
    update: vi.fn(() => ({ set })),
  };
  return {
    rows,
    lock,
    values,
    set,
    tx,
    actor: 4 as number | null,
    transaction: vi.fn(async (fn) => fn(tx)),
  };
});
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => mocks.actor }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ transaction: mocks.transaction }),
}));
beforeEach(() => {
  mocks.rows.length = 0;
  mocks.actor = 4;
  vi.clearAllMocks();
});
const record = (status: OrderStatus, owner = 4, payment: Date | null = new Date()) => ({
  userId: owner,
  status,
  payment,
  paymentReference: null,
  amount: "29.99",
});

it("paid unshipped and shipped/completed requests use the locked server status and amount, never pay or change order status", async () => {
  for (const [status, kind] of [
    [OrderStatus.PENDING_PACKING, "refund"],
    [OrderStatus.PENDING_SHIPPING, "refund"],
    [OrderStatus.PENDING_DELIVERY, "return_refund"],
    [OrderStatus.COMPLETED, "return_refund"],
  ] as const) {
    vi.clearAllMocks();
    mocks.rows.push([record(status)], []);
    const result = await requestAfterSale({
      orderId: 7,
      reason: "  Example request  ",
      expectedKind: kind,
      amount: "10000.00",
      userId: 99,
    });
    expect(result).toEqual({ ok: true, data: 101 });
    expect(mocks.lock.mock.calls).toEqual([["update"], ["update"]]);
    expect(mocks.tx.insert).toHaveBeenNthCalledWith(1, afterSaleRequests);
    expect(mocks.values).toHaveBeenNthCalledWith(1, {
      orderId: 7,
      userId: 4,
      kind,
      state: "requested",
      reason: "Example request",
      amount: "29.99",
    });
    expect(mocks.tx.insert).toHaveBeenNthCalledWith(2, afterSaleEvents);
    expect(mocks.values).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ actorId: 4, actorType: "customer", next: "requested" }),
    );
    expect(mocks.tx.update).toHaveBeenCalledExactlyOnceWith(orders);
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ buyerHiddenAt: null }),
    );
    expect(mocks.set.mock.calls[0]?.[0]).not.toHaveProperty("status");
  }
});
it("denies anonymous, wrong owner, unpaid, closed, refunded, changed fulfillment type, and duplicate active requests", async () => {
  mocks.actor = null;
  expect((await requestAfterSale({ orderId: 7, reason: "Example" })).ok).toBe(false);
  mocks.actor = 4;
  for (const status of [OrderStatus.CANCELED, OrderStatus.REFUNDED, OrderStatus.PENDING_PAYMENT]) {
    mocks.rows.push([record(status)]);
    expect((await requestAfterSale({ orderId: 7, reason: "Example" })).ok).toBe(false);
  }
  mocks.rows.push([record(OrderStatus.PENDING_PACKING, 8)]);
  expect((await requestAfterSale({ orderId: 7, reason: "Example" })).ok).toBe(false);
  mocks.rows.push([record(OrderStatus.COMPLETED, 4, null)]);
  expect((await requestAfterSale({ orderId: 7, reason: "Example" })).ok).toBe(false);
  mocks.rows.push([record(OrderStatus.PENDING_DELIVERY)]);
  expect(await requestAfterSale({ orderId: 7, reason: "Example", expectedKind: "refund" })).toEqual(
    { ok: false, error: "订单履约状态已变化，请重新确认售后类型" },
  );
  mocks.rows.push([record(OrderStatus.COMPLETED)], [{ id: 55 }]);
  expect(
    await requestAfterSale({ orderId: 7, reason: "Example", expectedKind: "return_refund" }),
  ).toEqual({ ok: false, error: "该订单已有进行中的售后申请" });
  expect((await requestAfterSale({ orderId: 7, reason: " " })).ok).toBe(false);
  expect((await requestAfterSale({ orderId: 7, reason: "a".repeat(501) })).ok).toBe(false);
  expect(mocks.tx.insert).not.toHaveBeenCalled();
  expect(mocks.tx.update).not.toHaveBeenCalled();
});
