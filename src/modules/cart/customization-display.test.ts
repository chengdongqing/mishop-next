import { beforeEach, expect, it, vi } from "vite-plus/test";
import { createHash } from "node:crypto";
import { cartCustomizationDisplayIssues } from "./customization-display";
import { snapshotIdentity } from "./customization";
import type { CartProduct } from "@/types/product";
import { nativeCheckoutConfig } from "@/modules/customization/checkout-mode";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import { presentationDigest } from "@/modules/customization/product-presentation-digest";

vi.mock("@/modules/customization/checkout-mode", () => ({ nativeCheckoutConfig: vi.fn() }));
const settings = emptyPresentation();
const meta = {
  product_id: 2,
  enabled: 1,
  revision: 5,
  published_revision: 3,
  published_digest: "a".repeat(64),
  preview_digest: "b".repeat(64),
  presentation_revision: 3,
  presentation: { ...settings, publishedSkuRevisions: [{ skuId: 3, attributeRevision: 2 }] },
};
function line(id = 1): CartProduct {
  const customization = {
    version: 1 as const,
    campaignId: 2,
    podProductId: 2,
    designRevision: "c".repeat(64),
    selections: {},
    display: [],
    production: {
      kind: "mishop.native-checkout",
      version: 1,
      hostProductId: 2,
      hostSkuId: 3,
      publication: {
        revision: 3,
        sourceArtifactDigest: meta.preview_digest,
        presentationDigest: presentationDigest(settings),
      },
    },
  };
  return {
    id,
    productId: 2,
    skuId: 3,
    attributeRevision: 2,
    price: "10.00",
    quantity: 1,
    checked: true,
    productName: "Fixture",
    skuName: "Blue",
    fullName: "Fixture Blue",
    pictureUrl: "",
    customization,
    lineKey: createHash("sha256").update(snapshotIdentity(customization)).digest("hex"),
  };
}
function dbWith(execute: ReturnType<typeof vi.fn>) {
  return { $client: { execute } } as unknown as Parameters<
    typeof cartCustomizationDisplayIssues
  >[0];
}
beforeEach(() => {
  vi.mocked(nativeCheckoutConfig).mockReturnValue({
    mode: "manual",
    origin: "https://example.invalid",
  });
});
it("checks modern frozen publication and SKU scope in one metadata-only batch; draft revisions do not make it stale", async () => {
  const a = line(),
    b = line(2);
  const execute = vi.fn().mockResolvedValue([[meta], []]);
  expect((await cartCustomizationDisplayIssues(dbWith(execute), [a, b])).size).toBe(0);
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][0]).toContain("JSON_EXTRACT(c.published_preview,'$.digest')");
  expect(execute.mock.calls[0][0]).not.toMatch(
    /customization_media|customization_records|SELECT\s+\*/i,
  );
  expect(execute.mock.calls[0][1]).toEqual([2]);
});
it("marks revoked/changed/malformed publication and stale SKU; hash tampering never queries", async () => {
  const a = line(),
    b = { ...line(2), attributeIssue: "SKU changed" },
    invalid = { ...line(3), lineKey: "f".repeat(64) };
  const execute = vi.fn().mockResolvedValue([[{ ...meta, published_revision: 4 }], []]);
  const issues = await cartCustomizationDisplayIssues(dbWith(execute), [a, b, invalid]);
  expect(issues.get(a)).toContain("版本已更新");
  expect(issues.get(b)).toContain("版本已更新");
  expect(issues.get(invalid)).toContain("损坏");
  execute.mockClear();
  expect((await cartCustomizationDisplayIssues(dbWith(execute), [invalid])).size).toBe(1);
  expect(execute).not.toHaveBeenCalled();
  for (const row of [
    { ...meta, enabled: 0 },
    { ...meta, published_revision: null },
    { ...meta, presentation_revision: null },
    {
      ...meta,
      presentation: { ...settings, publishedSkuRevisions: [{ skuId: 3, attributeRevision: 3 }] },
    },
    { ...meta, preview_digest: "c".repeat(64) },
  ]) {
    execute.mockResolvedValue([[row], []]);
    expect((await cartCustomizationDisplayIssues(dbWith(execute), [a])).get(a)).toContain(
      "版本已更新",
    );
  }
});
it("ordinary cart makes no publication query and unavailable metadata fails closed for custom cart only", async () => {
  const a = line(),
    ordinary = { ...line(2), lineKey: "", customization: null };
  const execute = vi.fn().mockRejectedValue(new Error("metadata unavailable"));
  expect((await cartCustomizationDisplayIssues(dbWith(execute), [ordinary])).size).toBe(0);
  expect(execute).not.toHaveBeenCalled();
  const issues = await cartCustomizationDisplayIssues(dbWith(execute), [ordinary, a]);
  expect(issues.get(a)).toContain("暂无法核对");
  expect(issues.has(ordinary)).toBe(false);
});
