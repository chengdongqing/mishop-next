import { beforeEach, expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import { requestAdminAfterSale } from "./service";

const db = vi.hoisted(() => {
  const selections: unknown[][] = [];
  const values = vi.fn();
  const tx = {
    select: vi.fn(() => ({
      from: () => ({
        where: () => ({
          for: async () => selections.shift() ?? [],
          limit: () => ({ for: async () => selections.shift() ?? [] }),
        }),
      }),
    })),
    insert: vi.fn(() => ({ values })),
    update: vi.fn(() => ({ set: () => ({ where: async () => [{ affectedRows: 0 }] }) })),
  };
  return { selections, tx, values, transaction: vi.fn((fn) => fn(tx)) };
});
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 11 }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ transaction: db.transaction }),
}));

beforeEach(() => {
  db.selections.length = 0;
  vi.clearAllMocks();
  db.values.mockImplementation(() => ({ $returningId: async () => [{ id: 100 }] }));
});

it("denies customers and read-only administrators without inserting a request", async () => {
  for (const grant of [[], [{ read: true, review: false }], [{ read: false, review: true }]]) {
    db.selections.push(grant);
    expect((await requestAdminAfterSale({ orderId: 90, reason: "Test reason" })).ok).toBe(false);
  }
  expect(db.tx.insert).not.toHaveBeenCalled();
});

it("creates a requested state for the original customer, with server-owned amount and admin audit", async () => {
  db.selections.push(
    [{ read: true, review: true }],
    [{ userId: 87, status: OrderStatus.PENDING_PACKING, payment: new Date(), amount: "123.45" }],
    [],
  );
  expect(
    await requestAdminAfterSale({
      orderId: 90,
      reason: "Test reason",
      amount: "999.00",
      userId: 11,
    }),
  ).toEqual({ ok: true, data: 100 });
  expect(db.values).toHaveBeenNthCalledWith(1, {
    orderId: 90,
    userId: 87,
    amount: "123.45",
    kind: "refund",
    state: "requested",
    reason: "Test reason",
  });
  expect(db.values).toHaveBeenNthCalledWith(2, {
    requestId: 100,
    actorId: 11,
    actorType: "admin",
    next: "requested",
    note: "Test reason",
  });
});

it("rejects duplicate active requests and ineligible cancelled/unpaid orders", async () => {
  db.selections.push(
    [{ read: true, review: true }],
    [{ userId: 87, status: OrderStatus.COMPLETED, payment: new Date(), amount: "123.45" }],
    [{ id: 1 }],
  );
  expect((await requestAdminAfterSale({ orderId: 90, reason: "Duplicate" })).ok).toBe(false);
  db.selections.push(
    [{ read: true, review: true }],
    [{ userId: 87, status: OrderStatus.CANCELED, payment: new Date(), amount: "123.45" }],
  );
  expect((await requestAdminAfterSale({ orderId: 90, reason: "Canceled" })).ok).toBe(false);
  db.selections.push(
    [{ read: true, review: true }],
    [{ userId: 87, status: OrderStatus.PENDING_PACKING, payment: null, amount: "123.45" }],
  );
  expect((await requestAdminAfterSale({ orderId: 90, reason: "Unpaid" })).ok).toBe(false);
  expect(db.tx.insert).not.toHaveBeenCalled();
});
