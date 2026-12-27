import { expect, it, vi } from "vite-plus/test";
import { assertNativePublication, lockNativePublicationMeta } from "./native-publication-guard";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import { presentationDigest } from "@/modules/customization/product-presentation-digest";
import { nativeSourceDigest } from "@/modules/customization/native-preview-projection";
import type { Transaction } from "@/infrastructure/database";
const product = { id: 5, name: "Synthetic product" };
const designs = [{ id: 10, payload: { id: 10, name: "Fixture layout" } }];
const config = {
  product_id: 5,
  revision: 2,
  published_revision: 2,
  published_digest: nativeSourceDigest(product, designs),
  preview_digest: "a".repeat(64),
};
const rows = ({ execute }: { execute: ReturnType<typeof vi.fn> }) =>
  ({ execute }) as unknown as Transaction;
const native = {
  productId: 5,
  lineKey: "b".repeat(64),
  customization: {
    version: 1 as const,
    campaignId: 5,
    podProductId: 5,
    designRevision: "a".repeat(64),
    display: [],
    selections: {},
    production: { kind: "mishop.native-checkout" },
  },
};
it("ordinary missing migration allowed, connectivity errors fail closed", async () => {
  const missing = vi.fn().mockRejectedValue({ cause: { code: "ER_NO_SUCH_TABLE" } });
  expect(await lockNativePublicationMeta(rows({ execute: missing }))).toBe(false);
  await expect(
    assertNativePublication(rows({ execute: missing }), false, [product], [{ productId: 5 }]),
  ).resolves.toBeUndefined();
  await expect(
    assertNativePublication(rows({ execute: missing }), false, [product], [native]),
  ).rejects.toBeDefined();
  const failed = vi.fn().mockRejectedValue({ code: "ECONNRESET" });
  await expect(lockNativePublicationMeta(rows({ execute: failed }))).rejects.toBeDefined();
});
it("ordinary line blocked if publication became mandatory before transaction commit", async () => {
  const execute = vi.fn().mockResolvedValue([[config], []]);
  await expect(
    assertNativePublication(rows({ execute }), true, [product], [{ productId: 5 }]),
  ).rejects.toThrow("需要先完成");
});
it("unchanged published design passes, stale config/revision/source digest rejected", async () => {
  const execute = vi
    .fn()
    .mockResolvedValueOnce([[config], []])
    .mockResolvedValueOnce([[{ artwork_id: 10, payload: designs[0].payload }], []]);
  await expect(
    assertNativePublication(rows({ execute }), true, [product], [native]),
  ).resolves.toBeUndefined();
  execute.mockReset().mockResolvedValueOnce([[{ ...config, revision: 3 }], []]);
  await expect(
    assertNativePublication(rows({ execute }), true, [product], [native]),
  ).rejects.toThrow("重新设计");
  execute
    .mockReset()
    .mockResolvedValueOnce([[config], []])
    .mockResolvedValueOnce([[{ artwork_id: 10, payload: { id: 10, name: "changed" } }], []]);
  await expect(
    assertNativePublication(rows({ execute }), true, [product], [native]),
  ).rejects.toThrow("重新设计");
});

it("locks exact 030 published settings and source digest for independently derived SKU view", async () => {
  const settings = {
    ...emptyPresentation(),
    skuRules: [{ skuId: 7, designs: [{ artworkId: 10, templateId: 1 }] }],
  };
  const bound = {
    ...native,
    skuId: 7,
    attributeRevision: 1,
    customization: {
      ...native.customization,
      designRevision: "c".repeat(64),
      production: {
        kind: "mishop.native-checkout",
        publication: {
          revision: 2,
          sourceArtifactDigest: config.preview_digest,
          presentationDigest: presentationDigest(settings),
        },
      },
    },
  };
  const run = (
    published: unknown,
    revision = 2,
    draftRevision = 2,
    publishedRevision = 2,
    attributeRevision = 1,
  ) =>
    assertNativePublication(
      rows({
        execute: vi
          .fn()
          .mockResolvedValueOnce([
            [{ ...config, revision: draftRevision, published_revision: publishedRevision }],
            [],
          ])
          .mockResolvedValueOnce([[{ published, published_revision: revision }], []]),
      }),
      true,
      [product],
      [{ ...bound, attributeRevision }],
    );
  await expect(run(settings)).resolves.toBeUndefined();
  await expect(run(settings, 2, 3)).resolves.toBeUndefined();
  const scoped = { ...settings, publishedSkuRevisions: [{ skuId: 7, attributeRevision: 1 }] };
  await expect(run(scoped)).resolves.toBeUndefined();
  await expect(run(scoped, 2, 3, 2, 2)).rejects.toThrow("重新设计");
  await expect(run(settings, 2, 3, 2, 2)).rejects.toThrow("重新设计");
  await expect(run(settings, 3, 3, 3)).rejects.toThrow("重新设计");
  await expect(run({ ...settings, skuRules: [] })).rejects.toThrow("重新设计");
  await expect(run(settings, 3)).rejects.toThrow("重新设计");
});
