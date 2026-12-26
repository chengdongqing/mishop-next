import { expect, it, vi } from "vite-plus/test";
import { getTableName } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import { demoIds, seedDemoData } from "./demo";

function recorder() {
  const records = new Map<string, Record<string, unknown>[]>();
  const execute = vi.fn(async () => {});
  const tx = {
    insert(table: Parameters<typeof getTableName>[0]) {
      const name = getTableName(table);
      return {
        values(value: Record<string, unknown> | Record<string, unknown>[]) {
          records.set(name, [
            ...(records.get(name) ?? []),
            ...(Array.isArray(value) ? value : [value]),
          ]);
          return Object.assign(Promise.resolve(), { $returningId: async () => [{ id: 1 }] });
        },
      };
    },
    execute,
  };
  return { tx: tx as unknown as Transaction, records, execute };
}
it("builds valid demo records with no external credentials or verified transactions", async () => {
  vi.stubEnv("MISHOP_PAYMENT_ENABLED", "false");
  vi.stubEnv("MISHOP_WECHAT_PAY_ENABLED", "false");
  vi.stubEnv("MISHOP_ALIPAY_ENABLED", "false");
  const f = recorder();
  try {
    await seedDemoData(f.tx, new Date("2026-01-01T00:00:00Z"));
    expect(f.records.get("orders")).toHaveLength(7);
    expect(f.records.get("order_items")).toHaveLength(7);
    expect(f.records.get("payment_attempts")).toHaveLength(5);
    for (const row of f.records.get("payment_attempts") ?? []) {
      expect(row.state).toBe("simulated");
      expect(row.merchantTradeNo).toMatch(/^SIMULATED-DEMO-/);
      expect(row.verifiedAt).toBeUndefined();
      expect(row.providerTransactionId).toBeUndefined();
    }
    expect(f.records.get("orders")?.at(-1)).toMatchObject({
      orderNumber: "DEMO-PENDING",
      paymentTime: null,
      paymentOrderNumber: null,
    });
    expect(f.records.get("products")?.find((p) => p.id === demoIds.customization)?.enabled).toBe(
      false,
    );
    expect(f.records.get("users")).toEqual([
      { id: 2, name: "本地演示客户（未启用）", enabled: false },
    ]);
  } finally {
    vi.unstubAllEnvs();
  }
});
