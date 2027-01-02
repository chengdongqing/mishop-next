import { describe, expect, it, vi } from "vite-plus/test";
import sharp from "sharp";
import { runNativePrintJob } from "./native-print-jobs";
import { nativeSnapshotDigest } from "./native-print-plan";
import type { CustomizationSnapshot } from "@/types/customization";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  prepare: vi.fn(),
  render: vi.fn(),
}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    $client: {
      execute: mocks.query,
      getConnection: async () => ({
        execute: mocks.query,
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn(),
        release: vi.fn(),
      }),
    },
  }),
}));
vi.mock("./native-print-plan", async (original) => ({
  ...(await original<typeof import("./native-print-plan")>()),
  prepareNativeOrderPrintPlan: mocks.prepare,
  prepareLocalTestOrderPrintPlan: mocks.prepare,
  prepareManualOrderPrintPlan: mocks.prepare,
}));
vi.mock("@pod/server/production/browser-renderer", async (original) => ({
  ...(await original<typeof import("@pod/server/production/browser-renderer")>()),
  renderWithBrowser: mocks.render,
}));

const snapshot: CustomizationSnapshot = {
  version: 1,
  campaignId: 7,
  podProductId: 7,
  designRevision: "a".repeat(64),
  selections: {},
  display: [],
  production: {
    kind: "mishop.native-checkout",
    fulfillment: "manual",
    hostProductId: 7,
    hostSkuId: 9,
    profile: { v: 1 },
    selection: { designs: [] },
    publication: {
      revision: 1,
      sourceArtifactDigest: "b".repeat(64),
      presentationDigest: "c".repeat(64),
    },
  },
};

describe("manual order production files", () => {
  it("requires the fulfillment grant and a verified payment before rendering, then stores only PNG output and proof", async () => {
    const key = nativeSnapshotDigest(snapshot);
    const line = {
      order_id: 1,
      order_item_id: 2,
      product_id: 7,
      sku_id: 9,
      quantity: 1,
      status: "pending_packing",
      payment_time: new Date("2026-01-01T00:00:00Z"),
      payment_order_number: "verified-transaction",
      line_key: key,
      customization: snapshot,
    };
    const png = await sharp({
      create: { width: 64, height: 32, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    mocks.render.mockResolvedValue(new Map([[3, png]]));
    mocks.prepare.mockResolvedValue({
      regions: [
        { printAreaId: 3, artworkId: 4, templateId: 1, widthPx: 64, heightPx: 32, dpi: 300 },
      ],
    });
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MISHOP_NATIVE_RENDER_ORIGIN", "http://127.0.0.1:3000");
    vi.stubEnv("MISHOP_NATIVE_RENDER_SECRET", "f".repeat(40));
    let paid = false;
    mocks.query.mockImplementation(async (sql: string, args: unknown[]) => {
      if (sql.includes("FROM admin_readers")) return [args[0] === 10 ? [{}] : []];
      if (sql.includes("FROM payment_attempts")) return [paid ? [{}] : []];
      if (sql.includes("FROM orders o INNER JOIN order_items")) return [[line]];
      if (sql.startsWith("SELECT") && sql.includes("FROM native_print_jobs"))
        return [
          sql.includes("WHERE event_id=") ? [{ status: "rendering", snapshot_digest: key }] : [],
        ];
      return [{ affectedRows: 1 }];
    });
    try {
      await expect(runNativePrintJob(1, 2, 4)).rejects.toThrow("Order files are unavailable");
      await expect(runNativePrintJob(1, 2, 10)).rejects.toThrow("Verified payment is required");
      expect(mocks.render).not.toHaveBeenCalled();
      paid = true;
      line.status = "pending_shipping";
      await expect(runNativePrintJob(1, 2, 10)).resolves.toMatchObject({
        mockFulfillment: false,
        status: "outputs_reported",
        outputs: [{ widthPx: 64, heightPx: 32, dpi: 300 }],
      });
      const output = mocks.query.mock.calls.find(([sql]) =>
        sql.startsWith("INSERT INTO native_print_outputs"),
      );
      expect(await sharp(output?.[1][9]).metadata()).toMatchObject({
        format: "png",
        width: 64,
        height: 32,
        density: 300,
      });
      expect(
        mocks.query.mock.calls
          .map(([sql]) => sql)
          .filter((sql) => /^(UPDATE|INSERT|DELETE)/.test(sql))
          .every((sql) => /native_print_(jobs|outputs)/.test(sql)),
      ).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      vi.clearAllMocks();
    }
  });
});

it("isolates verified local test rendering from real payment and requires matching simulated ledger", async () => {
  const testSnapshot = structuredClone(snapshot);
  delete testSnapshot.production!.fulfillment;
  testSnapshot.production!.localTest = {
    v: 1,
    printStatus: "blocked",
    reason: "source_resolution",
  };
  const key = nativeSnapshotDigest(testSnapshot);
  const line = {
    order_id: 1,
    order_item_id: 2,
    product_id: 7,
    sku_id: 9,
    quantity: 1,
    status: "pending_shipping",
    payment_time: new Date(),
    payment_order_number: "SIMULATED-123",
    line_key: key,
    customization: testSnapshot,
  };
  const request = new Headers({
    host: "localhost:3000",
    origin: "http://localhost:3000",
    "sec-fetch-site": "same-origin",
  });
  const png = await sharp({ create: { width: 64, height: 32, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  mocks.render.mockResolvedValue(new Map([[3, png]]));
  mocks.prepare.mockResolvedValue({
    qualityWarnings: ["source_resolution"],
    regions: [{ printAreaId: 3, artworkId: 4, templateId: 1, widthPx: 64, heightPx: 32, dpi: 300 }],
  });
  for (const [k, v] of Object.entries({
    NODE_ENV: "production",
    VERCEL: "",
    DATABASE_URL: "mysql://localhost/mishop",
    AUTH_URL: "http://localhost:3000",
    AUTH_SECRET: "synthetic-fixture-auth-secret-for-print-tests",
    MISHOP_NATIVE_CHECKOUT_ENABLED: "false",
    MISHOP_NATIVE_CHECKOUT_LOCAL: "1",
    MISHOP_NATIVE_CHECKOUT_TEST: "0",
    MISHOP_PAYMENT_SIMULATION_ENABLED: "true",
    MISHOP_PAYMENT_ENABLED: "false",
    MISHOP_WECHAT_PAY_ENABLED: "false",
    MISHOP_ALIPAY_ENABLED: "false",
  }))
    vi.stubEnv(k, v);
  let paid = false;
  let existing:
    | {
        event_id: string;
        status: string;
        snapshot_digest: string;
        line_key: string;
        plan: unknown;
        proof: unknown;
      }
    | undefined;
  mocks.query.mockImplementation(async (sql: string, args: unknown[]) => {
    if (sql.includes("FROM admin_readers")) return [args[0] === 10 ? [{}] : []];
    if (sql.includes("FROM payment_attempts"))
      return [
        paid && sql.includes("p.state='simulated'") && sql.includes("DATABASE()='mishop'")
          ? [{}]
          : [],
      ];
    if (sql.includes("FROM orders o INNER JOIN order_items")) return [[line]];
    if (sql.startsWith("SELECT") && sql.includes("FROM native_print_jobs"))
      return [
        sql.includes("WHERE event_id=")
          ? [{ status: "rendering", snapshot_digest: key }]
          : existing
            ? [existing]
            : [],
      ];
    return [{ affectedRows: 1 }];
  });
  try {
    await expect(runNativePrintJob(1, 2, 10)).rejects.toThrow("Local test printing is unavailable");
    await expect(runNativePrintJob(1, 2, 10, request)).rejects.toThrow(
      "Verified simulated receipt is required",
    );
    paid = true;
    await expect(runNativePrintJob(1, 2, 4, request)).rejects.toThrow(
      "Order files are unavailable",
    );
    expect(mocks.render).not.toHaveBeenCalled();
    await expect(runNativePrintJob(1, 2, 10, request)).resolves.toMatchObject({
      mockFulfillment: true,
      testOnly: true,
      qualityWarnings: ["source_resolution"],
      status: "outputs_reported",
    });
    expect(mocks.render).toHaveBeenCalledOnce();
    const priorProof = { testOnly: true, status: "outputs_reported", outputs: [] };
    existing = {
      event_id: "prior-event",
      status: "outputs_reported",
      snapshot_digest: key,
      line_key: key,
      plan: { regions: [] },
      proof: priorProof,
    };
    await expect(runNativePrintJob(1, 2, 10, request)).resolves.toEqual(priorProof);
    expect(mocks.render).toHaveBeenCalledOnce();
    mocks.render.mockRejectedValueOnce(new Error("synthetic renderer failure"));
    await expect(runNativePrintJob(1, 2, 10, request, true)).rejects.toThrow(
      "Native rendering failed",
    );
    expect(
      mocks.query.mock.calls.some(
        ([sql, args]) =>
          sql.includes("status='outputs_reported',plan=?,proof=?") &&
          args[1] === JSON.stringify(priorProof),
      ),
    ).toBe(true);
    await expect(runNativePrintJob(1, 2, 10, request, true)).resolves.toMatchObject({
      testOnly: true,
      status: "outputs_reported",
    });
    expect(
      mocks.query.mock.calls.some(
        ([sql]) =>
          sql.startsWith("INSERT INTO native_print_outputs") &&
          sql.includes("ON DUPLICATE KEY UPDATE"),
      ),
    ).toBe(true);
    line.status = "refunded";
    await expect(runNativePrintJob(1, 2, 10, request)).rejects.toThrow("Order is not eligible");
    vi.stubEnv("MISHOP_PAYMENT_ENABLED", "true");
    await expect(runNativePrintJob(1, 2, 10, request)).rejects.toThrow(
      "Local test printing is unavailable",
    );
  } finally {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  }
});
