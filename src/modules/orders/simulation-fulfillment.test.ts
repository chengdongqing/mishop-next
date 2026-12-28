import { createHash } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { OrderStatus, PaymentMethod } from "@/enums/order";
import { getDatabase } from "@/infrastructure/database";
import { snapshotIdentity } from "@/modules/cart/customization";
import { fulfillOrder } from "@/modules/admin/fulfillment";
import { confirmReceipt } from "./receive";
import { simulatedCarrier, type AuthorizeSimulatedReceipt } from "./simulation-fulfillment";
import { simulationRequestAllowed, verifiedSimulatedOrder } from "@/modules/payments/simulation";
import type { CustomizationSnapshot } from "@/types/customization";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));

const local = new Headers({
  host: "localhost:3000",
  origin: "http://localhost:3000",
  "sec-fetch-site": "same-origin",
});
const authorizeReceipt: AuthorizeSimulatedReceipt = (tx, order, lines) =>
  verifiedSimulatedOrder(tx, order, lines, local);
const cross = new Headers({ host: "localhost:3000", origin: "http://other.invalid" });
const reference = "SIMULATED-aabbccddee112233445566";
const saved: CustomizationSnapshot = {
  version: 1,
  campaignId: 1,
  podProductId: 1,
  designRevision: "a".repeat(64),
  selections: {},
  display: [],
  production: {
    kind: "mishop.native-checkout",
    localTest: { v: 1, printStatus: "blocked", reason: "source_resolution" },
  },
};
const line = {
  lineKey: createHash("sha256").update(snapshotIdentity(saved)).digest("hex"),
  customization: saved,
};
const paid = {
  id: 7,
  paymentReference: reference,
  paymentMethod: PaymentMethod.WECHAT_PAY,
  paymentTime: new Date(),
  amount: "19.00",
  recipientName: "Synthetic",
  recipientPhone: "13800000001",
  recipientAddress: "Synthetic",
  company: "Example Courier",
  tracking: "TEST-ABC123",
};
const attempt = {
  orderId: 7,
  activeOrderId: 7,
  state: "simulated",
  merchantTradeNo: reference,
  provider: "wechat_pay",
  currency: "CNY",
  amountMinor: 1900,
  verifiedAt: null,
  providerTransactionId: null,
};
function env() {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("MISHOP_PAYMENT_SIMULATION_TEST", "1");
  vi.stubEnv("MISHOP_PAYMENT_SIMULATION_ENABLED", "true");
  vi.stubEnv("MISHOP_PAYMENT_ENABLED", "false");
  vi.stubEnv("MISHOP_WECHAT_PAY_ENABLED", "false");
  vi.stubEnv("MISHOP_ALIPAY_ENABLED", "false");
  vi.stubEnv("DATABASE_URL", "mysql://fixture:synthetic@127.0.0.1:3317/mishop_test");
  vi.stubEnv("VERCEL", undefined);
}
function mockTx(responses: unknown[][], name = "mishop_test") {
  const q = vi.fn();
  for (const res of responses) q.mockResolvedValueOnce(res);
  const set = vi.fn(() => ({ where: async () => [{ affectedRows: 1 }] })),
    values = vi.fn(async () => []);
  const tx = {
    select: vi.fn(() => ({
      from: () => ({
        where: () => ({ for: q, limit: () => ({ for: q }), orderBy: () => ({ limit: q }) }),
      }),
    })),
    execute: vi.fn(async () => [[{ name }]]),
    update: vi.fn(() => ({ set })),
    insert: vi.fn(() => ({ values })),
  };
  const db = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(tx),
  } as unknown as ReturnType<typeof getDatabase>;
  vi.mocked(getDatabase).mockReturnValue(db);
  return { db, tx, set, values };
}
it("simulates pack, ship and receipt only through an authentic locked sandbox ledger; never external calls", async () => {
  env();
  try {
    const pack = mockTx([
      [{ allowed: true }],
      [{ ...paid, status: OrderStatus.PENDING_PACKING }],
      [line],
      [attempt],
      [],
      [{ packingAt: null, shippedAt: null }],
    ]);
    expect((await fulfillOrder({ id: 7, action: "simulate-pack" }, local)).ok).toBe(true);
    expect(pack.set).toHaveBeenNthCalledWith(1, { status: OrderStatus.PENDING_SHIPPING });
    expect(pack.values).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: 7,
        actorId: 42,
        nextStatus: OrderStatus.PENDING_SHIPPING,
        expressCompany: null,
      }),
    );
    const ship = mockTx([
      [{ allowed: true }],
      [{ ...paid, status: OrderStatus.PENDING_SHIPPING }],
      [line],
      [attempt],
      [],
      [{ packingAt: new Date(), shippedAt: null }],
    ]);
    expect((await fulfillOrder({ id: 7, action: "simulate-ship" }, local)).ok).toBe(false);
    expect(ship.tx.update).not.toHaveBeenCalled();
    expect(
      (
        await fulfillOrder(
          { id: 7, action: "simulate-ship", company: paid.company, tracking: paid.tracking },
          local,
        )
      ).ok,
    ).toBe(true);
    expect(ship.set).toHaveBeenNthCalledWith(1, {
      status: OrderStatus.PENDING_DELIVERY,
      expressCompany: paid.company,
      expressNumber: paid.tracking,
    });
    expect(ship.values).toHaveBeenCalledWith(
      expect.objectContaining({
        expressCompany: paid.company,
        expressNumber: paid.tracking,
        nextStatus: OrderStatus.PENDING_DELIVERY,
      }),
    );
    const withoutProof = mockTx([[{ ...paid, status: OrderStatus.PENDING_DELIVERY }], [line]]);
    expect(await confirmReceipt(withoutProof.db, 1, 7)).toBe(false);
    expect(withoutProof.tx.update).not.toHaveBeenCalled();
    const receive = mockTx([
      [{ ...paid, status: OrderStatus.PENDING_DELIVERY }],
      [line],
      [attempt],
      [],
      [{ company: paid.company, tracking: paid.tracking }],
    ]);
    expect(await confirmReceipt(receive.db, 1, 7, authorizeReceipt)).toBe(true);
    expect(receive.set).toHaveBeenNthCalledWith(1, { status: OrderStatus.COMPLETED });
    const historic = { company: simulatedCarrier, tracking: "SIMULATED-7" };
    const historicReceipt = mockTx([
      [{ ...paid, ...historic, status: OrderStatus.PENDING_DELIVERY }],
      [line],
      [attempt],
      [],
      [historic],
    ]);
    expect(await confirmReceipt(historicReceipt.db, 1, 7, authorizeReceipt)).toBe(true);
    const duplicate = mockTx([[{ ...paid, status: OrderStatus.COMPLETED }]]);
    expect(await confirmReceipt(duplicate.db, 1, 7, authorizeReceipt)).toBe(false);
    expect(duplicate.tx.update).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
it("denies non-local, unauthorized, invalid ledger/marker, normal-operation bypass, wrong database and mismatched shipment audit", async () => {
  env();
  try {
    expect(simulationRequestAllowed(local)).toBe(true);
    expect(simulationRequestAllowed(cross)).toBe(false);
    const status = OrderStatus.PENDING_PACKING;
    const invalid: [unknown[][], Headers, string][] = [
      [[[{ allowed: false }]], local, "mishop_test"],
      [[[{ allowed: true }], [{ ...paid, status }], [line]], cross, "mishop_test"],
      [[[{ allowed: true }], [{ ...paid, status }], [line]], local, "other"],
      [
        [[{ allowed: true }], [{ ...paid, status }], [line], [{ ...attempt, state: "paid" }]],
        local,
        "mishop_test",
      ],
      [
        [[{ allowed: true }], [{ ...paid, status }], [line], [{ ...attempt, amountMinor: 1 }]],
        local,
        "mishop_test",
      ],
      [
        [
          [{ allowed: true }],
          [{ ...paid, status }],
          [line],
          [{ ...attempt, verifiedAt: new Date() }],
        ],
        local,
        "mishop_test",
      ],
      [
        [[{ allowed: true }], [{ ...paid, status }], [{ ...line, lineKey: "b".repeat(64) }]],
        local,
        "mishop_test",
      ],
      [
        [
          [{ allowed: true }],
          [{ ...paid, status }],
          [
            {
              lineKey: "a".repeat(64),
              customization: { ...saved, production: { kind: "mishop.native-checkout" } },
            },
          ],
        ],
        local,
        "mishop_test",
      ],
    ];
    for (const [rows, head, name] of invalid) {
      const fixture = mockTx(rows, name);
      expect((await fulfillOrder({ id: 7, action: "simulate-pack" }, head)).ok).toBe(false);
      expect(fixture.tx.update).not.toHaveBeenCalled();
      expect(fixture.tx.insert).not.toHaveBeenCalled();
    }
    const normal = mockTx([[{ allowed: true }], [{ ...paid, status }], [line]]);
    expect((await fulfillOrder({ id: 7, action: "pack" }, local)).ok).toBe(false);
    expect(normal.tx.update).not.toHaveBeenCalled();
    const wrongShip = mockTx([
      [{ ...paid, status: OrderStatus.PENDING_DELIVERY, tracking: "TAMPERED123" }],
      [line],
      [attempt],
      [],
      [{ company: paid.company, tracking: paid.tracking }],
    ]);
    expect(await confirmReceipt(wrongShip.db, 1, 7, authorizeReceipt)).toBe(false);
    expect(wrongShip.tx.update).not.toHaveBeenCalled();
    vi.stubEnv("MISHOP_PAYMENT_ENABLED", "true");
    expect(simulationRequestAllowed(local)).toBe(false);
    vi.stubEnv("MISHOP_PAYMENT_ENABLED", "false");
    vi.stubEnv("NODE_ENV", "production");
    expect(simulationRequestAllowed(local)).toBe(false);
    vi.stubEnv("DATABASE_URL", "mysql://fixture:synthetic@127.0.0.1:3306/mishop");
    expect(simulationRequestAllowed(local)).toBe(true);
    expect(simulationRequestAllowed(cross)).toBe(false);
    vi.stubEnv("AUTH_URL", "https://shop.example.invalid");
    expect(simulationRequestAllowed(local)).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
