import { expect, it } from "vite-plus/test";
import { nativeUnitPrice, nativeFeePerUnit, nativeFeeSnapshotSchema } from "./native-fee-snapshot";
import { calcOrderSummary } from "@/modules/orders/summary";
const pricing = {
  v: 1,
  currency: "CNY",
  feePerUnit: "4.25",
  fees: [
    {
      kind: "template",
      artworkId: 1,
      templateId: 1,
      label: "Template",
      perUnit: "2.00",
      total: "2.00",
    },
    {
      kind: "option",
      artworkId: 1,
      templateId: 1,
      layerId: 2,
      optionId: 3,
      label: "Option",
      perUnit: "1.25",
      total: "1.25",
    },
    {
      kind: "text",
      artworkId: 1,
      templateId: 1,
      layerId: 3,
      label: "Text",
      perUnit: "1.00",
      total: "1.00",
    },
  ],
};
const snapshot = {
  version: 1 as const,
  campaignId: 1,
  podProductId: 1,
  designRevision: "test",
  selections: {},
  display: [],
  production: { kind: "mishop.native-checkout", pricing },
};
it("adds authoritative per-unit customization fee exactly once and multiplies quantity, preserving ordinary flash discount", () => {
  expect(nativeFeePerUnit(snapshot)).toBe("4.25");
  expect(nativeUnitPrice("9.90", snapshot)).toBe("14.15");
  expect(nativeUnitPrice("9.90", null)).toBe("9.90");
  expect(
    calcOrderSummary([
      { price: nativeUnitPrice("9.90", snapshot), quantity: 2 },
      { price: "3.00", ordinaryPrice: "5.00", quantity: 1 },
    ]),
  ).toMatchObject({ payableAmount: "31.3", discountAmount: "2" });
});
it("rejects inconsistent/malicious fee snapshot rather than silently undercharge", () => {
  expect(nativeFeeSnapshotSchema.safeParse({ ...pricing, feePerUnit: "0.01" }).success).toBe(false);
  expect(() =>
    nativeUnitPrice("9.90", {
      ...snapshot,
      production: { ...snapshot.production, pricing: { ...pricing, feePerUnit: "-1" } },
    }),
  ).toThrow();
});
