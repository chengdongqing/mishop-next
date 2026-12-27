import { beforeEach, expect, it, vi } from "vite-plus/test";
const execute = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({ $client: { execute } }) }));
import {
  nativeCustomizationStatus,
  readPublishedNativeRecord,
  publishedSkuMatches,
  nativeCustomizationOffer,
} from "./published-customization";
import { parsePublishedPresentation, publishPresentation } from "./product-presentation";
import { emptyPresentation, nativePresentationSchema } from "./product-presentation-model";
import { nativeSourceDigest } from "./native-preview-projection";
const settings = {
  ...emptyPresentation(),
  display: { ...emptyPresentation().display, formMode: "drawer" as const },
};
const presentation = { ...settings, publishedSkuRevisions: [{ skuId: 157, attributeRevision: 2 }] };
const base = {
  product_id: 66,
  name: "Catalog current name",
  enabled: 1,
  revision: 9,
  published_revision: 8,
  published_digest: "a".repeat(64),
  published_preview: { product: { id: 66, name: "Frozen original" }, digest: "b".repeat(64) },
  artwork_id: null,
  payload: null,
  published_presentation: presentation,
  presentation_revision: 8,
  published_mockup_assets: [],
};
beforeEach(() => execute.mockReset());
it("keeps frozen publication visible after draft save, with only published presentation and title", async () => {
  execute.mockResolvedValueOnce([
    [{ revision: 9, published_revision: 8, has_digest: 1, has_frozen_preview: 1 }],
  ]);
  expect(await nativeCustomizationStatus(66)).toEqual({ required: true, available: true });
  execute.mockResolvedValueOnce([[base]]);
  const record = await readPublishedNativeRecord(66, true);
  expect(record).toMatchObject({
    current: true,
    draftCurrent: false,
    revision: 9,
    publishedRevision: 8,
    product: { id: 66, name: "Frozen original" },
    presentation: settings,
    skuScope: [{ skuId: 157, attributeRevision: 2 }],
    designs: [],
  });
  expect(execute.mock.calls[1][0]).toContain("s.published AS published_presentation");
  expect(execute.mock.calls[1][0]).not.toContain("s.draft");
  expect(publishedSkuMatches(record!, 157, 2, true)).toBe(true);
  expect(publishedSkuMatches(record!, 157, 3, true)).toBe(false);
  expect(publishedSkuMatches(record!, 158, 1, true)).toBe(false);
});
it("fails closed on malformed published payload and SKU mismatches, never ordinary", async () => {
  execute.mockResolvedValueOnce([[{ ...base, published_preview: "malformed" }]]);
  expect(await nativeCustomizationOffer(66)).toEqual({ required: true, available: false });
  execute.mockResolvedValueOnce([[{ ...base, presentation_revision: 9 }]]);
  expect((await readPublishedNativeRecord(66))?.current).toBe(false);
  execute
    .mockResolvedValueOnce([[base]])
    .mockResolvedValueOnce([[{ id: 157, attribute_revision: 3 }]]);
  expect(await nativeCustomizationOffer(66, 157)).toEqual({ required: true, available: false });
  expect(execute.mock.calls[2][0]).toContain("AND c.published_preview IS NULL");
});
it("legacy missing immutable preview is available only when its source identity exactly matches", async () => {
  const design = { id: 7, payload: { id: 7 } },
    product = { id: 66, name: "Catalog current name" };
  const digest = nativeSourceDigest(product, [design]);
  const row = {
    ...base,
    revision: 8,
    published_digest: digest,
    published_preview: null,
    artwork_id: 7,
    payload: design.payload,
  };
  execute.mockResolvedValueOnce([[row]]);
  expect((await readPublishedNativeRecord(66))?.current).toBe(true);
  execute.mockResolvedValueOnce([[{ ...row, revision: 9 }]]);
  expect((await readPublishedNativeRecord(66))?.current).toBe(false);
});
it("published scope is server-only, frozen atomically and rejects duplicate IDs", async () => {
  expect(() => nativePresentationSchema.parse(presentation)).toThrow();
  expect(parsePublishedPresentation(presentation)).toEqual({
    presentation: settings,
    skuScope: [{ skuId: 157, attributeRevision: 2 }],
  });
  expect(() =>
    parsePublishedPresentation({
      ...presentation,
      publishedSkuRevisions: [
        { skuId: 1, attributeRevision: 1 },
        { skuId: 1, attributeRevision: 2 },
      ],
    }),
  ).toThrow();
  await publishPresentation(
    { execute } as unknown as Parameters<typeof publishPresentation>[0],
    66,
    true,
    10,
    [],
    {
      presentation: settings,
      skuScope: [{ skuId: 157, attributeRevision: 2 }],
    },
  );
  expect(String(execute.mock.calls[0][0])).toContain(
    "ON DUPLICATE KEY UPDATE published=VALUES(published)",
  );
  expect(JSON.parse(execute.mock.calls[0][1][1])).toEqual(settings);
  expect(JSON.parse(execute.mock.calls[0][1][2])).toEqual(presentation);
});
