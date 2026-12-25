import { it, expect, vi } from "vite-plus/test";
import fixture from "@/docs/examples/pod-runtime-rich-fixture.json";
import type { PoolConnection } from "mysql2/promise";
import { buildNativeCheckoutLine } from "./native-checkout-selection";
import {
  materializeNativePrintPlan,
  nativeDigest,
  parseNativePrintProfile,
  readNativeCheckoutProduction,
} from "./native-print-plan";
import { prepareRichNativePreview, verifyRichNativePreview } from "./native-preview-rich";
import type { OrderPaidEvent } from "@pod/server/production/protocol";
vi.mock("server-only", () => ({}));
vi.mock("./public-product", () => ({ readPublishedNativeRecord: vi.fn() }));
vi.mock("./native-preview-public", () => ({ validatePreviewSku: vi.fn() }));
async function synthetic() {
  const art = JSON.parse(JSON.stringify(fixture.campaign.products[0].printAreas[0].artwork));
  art.document.templates = [
    { ...art.document.templates[0], layers: [art.document.templates[0].layers[0]] },
  ];
  art.resources = [];
  const prepared = await prepareRichNativePreview({
    connection: { execute: vi.fn(async () => [[]]) } as unknown as PoolConnection,
    product: { id: 100, name: "Synthetic print" },
    designs: [
      {
        id: art.id,
        payload: {
          id: art.id,
          name: art.name,
          width: art.width,
          high: art.height,
          style: "PNG-RGB",
          type: "image",
          templates: art.document.templates,
          clipart_categories: [],
        },
      },
    ],
  });
  if (!prepared.ok) throw Error(prepared.message);
  const snapshot = prepared.snapshot;
  expect(verifyRichNativePreview(snapshot)).not.toBeNull();
  const raw = {
    version: 1,
    campaignId: 100,
    podProductId: 100,
    designRevision: snapshot.digest,
    designs: [{ artworkId: art.id, templateId: 1, answers: [] }],
  };
  const profile = parseNativePrintProfile(
    {
      v: 1,
      productId: 100,
      designRevision: snapshot.digest,
      regions: [{ printAreaId: art.id, widthMm: (400 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
    },
    snapshot,
  );
  return { snapshot, raw, profile };
}
it("materializes exact physical 300 DPI immutable RGB artwork, binds SKU and rejects changed event/profile", async () => {
  const { snapshot, raw, profile } = await synthetic();
  const line = buildNativeCheckoutLine(snapshot, profile, 1000, raw);
  expect(buildNativeCheckoutLine(snapshot, profile, 1001, raw).lineKey).not.toBe(line.lineKey);
  expect(readNativeCheckoutProduction(line.snapshot).selection).toEqual(raw);
  const event: OrderPaidEvent = {
    v: 1,
    eventId: "12345678-1234-1234-1234-123456789abc",
    type: "order.paid",
    occurredAt: "2026-01-01T00:00:00.000Z",
    orderId: 1,
    orderItemId: 2,
    hostProductId: 100,
    hostSkuId: 1000,
    quantity: 1,
    campaignId: 100,
    podProductId: 100,
    designRevision: snapshot.digest,
    customizationId: line.lineKey.slice(0, 48),
    selectionDigest: nativeDigest(raw),
    snapshotDigest: line.lineKey,
  };
  const reader = vi.fn(async () => {
    throw Error("no approved bytes expected");
  });
  const plan = await materializeNativePrintPlan(event, line.snapshot, reader);
  expect(plan.regions[0]).toMatchObject({ widthPx: 400, heightPx: 300, dpi: 300 });
  expect(plan.regions[0].layers).toHaveLength(1);
  expect(reader).not.toHaveBeenCalled();
  await expect(
    materializeNativePrintPlan({ ...event, hostSkuId: 1001 }, line.snapshot, reader),
  ).rejects.toThrow();
  const changed = structuredClone(line.snapshot);
  (changed.production!.profile as typeof profile).regions[0].dpi = 600;
  expect(() => readNativeCheckoutProduction(changed)).toThrow();
  expect(() =>
    parseNativePrintProfile(
      { v: 1, productId: 101, designRevision: snapshot.digest, regions: profile.regions },
      snapshot,
    ),
  ).toThrow();
});
