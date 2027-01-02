import { it, expect, vi } from "vite-plus/test";
import fixture from "@/docs/examples/pod-runtime-rich-fixture.json";
import type { PoolConnection } from "mysql2/promise";
import { isManualNativeOrderLine } from "./manual-order-line";
import { buildNativeCheckoutLine } from "./customization-checkout";
import {
  materializeNativePrintPlan,
  prepareLocalTestOrderPrintPlan,
  nativeLineKey,
  nativeDigest,
  parseNativePrintProfile,
  readNativeCheckoutProduction,
} from "./native-print-plan";
import { prepareRichNativePreview, verifyRichNativePreview } from "./native-preview-rich";
import type { OrderPaidEvent } from "@pod/server/production/protocol";
vi.mock("server-only", () => ({}));
vi.mock("./published-customization", () => ({
  readPublishedNativeRecord: vi.fn(),
  readPublishedNativeSku: vi.fn(
    async (record, skuId) =>
      record.skuScope?.some(
        (row: { skuId: number; attributeRevision: number }) =>
          row.skuId === skuId && row.attributeRevision === 1,
      ) ?? false,
  ),
}));
vi.mock("./published-preview-access", () => ({ validatePreviewSku: vi.fn() }));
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
  const local = structuredClone(line.snapshot);
  local.production!.localTest = { v: 1, printStatus: "verified" };
  const localKey = nativeLineKey(local);
  const localEvent = { ...event, snapshotDigest: localKey, customizationId: localKey.slice(0, 48) };
  await expect(materializeNativePrintPlan(localEvent, local)).rejects.toThrow(
    "permanently ineligible",
  );
  const localPlan = await prepareLocalTestOrderPrintPlan(localEvent, local);
  expect(localPlan.regions[0]).toMatchObject({ widthPx: 400, heightPx: 300, dpi: 300 });
  local.production!.localTest = { v: 1, printStatus: "blocked", reason: "source_resolution" };
  const reviewKey = nativeLineKey(local);
  await expect(
    prepareLocalTestOrderPrintPlan(
      { ...event, snapshotDigest: reviewKey, customizationId: reviewKey.slice(0, 48) },
      local,
    ),
  ).resolves.toMatchObject({ regions: [{ dpi: 300 }] });
  local.production!.localTest = { v: 1, printStatus: "blocked", reason: "nested_groups" };
  expect(() => prepareLocalTestOrderPrintPlan(localEvent, local)).toThrow("not verified");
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

import { readPublishedNativeRecord } from "./published-customization";
import {
  nativeCheckoutReady,
  resolveNativeCheckoutSnapshot,
  resolveNativeCheckoutSnapshotDetailed,
  revalidateNativeCheckoutSnapshotDetailed,
} from "./customization-checkout";
import * as printModule from "./native-print-plan";
import { emptyPresentation } from "./product-presentation-model";
it("actual local mode requires complete current published physical regions and immutable selection", async () => {
  const { snapshot, raw, profile } = await synthetic();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("DATABASE_URL", "mysql://fixture:synthetic@localhost:3306/mishop");
  vi.stubEnv("MISHOP_NATIVE_CHECKOUT_LOCAL", "1");
  vi.stubEnv("MISHOP_NATIVE_CHECKOUT_TEST", "0");
  vi.stubEnv("MISHOP_PAYMENT_SIMULATION_ENABLED", "true");
  for (const name of [
    "MISHOP_PAYMENT_ENABLED",
    "MISHOP_WECHAT_PAY_ENABLED",
    "MISHOP_ALIPAY_ENABLED",
  ])
    vi.stubEnv(name, "false");
  const record = {
    product: snapshot.product,
    revision: 1,
    publishedRevision: 1,
    current: true,
    skuScope: [{ skuId: 1000, attributeRevision: 1 }],
    designs: [],
    preview: snapshot,
    presentation: emptyPresentation(),
    mockupAssets: [],
  };
  try {
    vi.mocked(readPublishedNativeRecord).mockResolvedValue(record);
    expect(await nativeCheckoutReady(100, 1000)).toBe(false);
    const published = {
      ...record,
      presentation: {
        ...record.presentation,
        regions: profile.regions.map((r) => ({
          artworkId: r.printAreaId,
          widthMm: r.widthMm,
          heightMm: r.heightMm,
          dpi: r.dpi,
        })),
      },
    };
    vi.mocked(readPublishedNativeRecord).mockResolvedValue(published);
    expect(await nativeCheckoutReady(100, 1000)).toBe(true);
    expect(
      await resolveNativeCheckoutSnapshot({
        productId: 100,
        skuId: 1000,
        revision: snapshot.digest,
        selection: raw,
      }),
    ).toMatchObject({
      snapshot: { designRevision: snapshot.digest, production: { hostSkuId: 1000 } },
    });
    expect(
      await resolveNativeCheckoutSnapshot({
        productId: 100,
        skuId: 1000,
        revision: "wrong",
        selection: raw,
      }),
    ).toBeNull();
    const specific = {
      ...published,
      presentation: {
        ...published.presentation,
        regions: published.presentation.regions.map((r) => ({
          ...r,
          skuId: 1000,
          widthMm: r.widthMm * 2,
          heightMm: r.heightMm * 2,
        })),
      },
    };
    vi.mocked(readPublishedNativeRecord).mockResolvedValue(specific);
    expect(await nativeCheckoutReady(100, 1001)).toBe(false);
    const skuLine = await resolveNativeCheckoutSnapshot({
      productId: 100,
      skuId: 1000,
      revision: snapshot.digest,
      selection: raw,
    });
    expect(skuLine?.snapshot.production?.profile).toEqual({
      ...profile,
      regions: profile.regions.map((r) => ({
        ...r,
        widthMm: r.widthMm * 2,
        heightMm: r.heightMm * 2,
      })),
    });
    vi.mocked(readPublishedNativeRecord).mockResolvedValue(published);
    const sharedLine = await resolveNativeCheckoutSnapshot({
      productId: 100,
      skuId: 1000,
      revision: snapshot.digest,
      selection: raw,
    });
    expect(sharedLine?.lineKey).not.toBe(skuLine?.lineKey);
    const request = { productId: 100, skuId: 1000, revision: snapshot.digest, selection: raw };
    expect(sharedLine?.snapshot.production?.localTest).toEqual({ v: 1, printStatus: "verified" });
    // Production entry fails *before* reading any real asset, independent of config.
    await expect(
      printModule.materializeNativePrintPlan({} as OrderPaidEvent, sharedLine!.snapshot),
    ).rejects.toThrow("permanently ineligible");
    const spy = vi.spyOn(printModule, "materializeNativePrintPlan");
    try {
      spy.mockRejectedValueOnce(
        new ProductionError("unsupported_design", "source image resolution below print DPI"),
      );
      const blocked = await resolveNativeCheckoutSnapshotDetailed(request);
      expect(blocked).toMatchObject({
        ok: true,
        line: {
          snapshot: {
            production: {
              localTest: { v: 1, printStatus: "blocked", reason: "source_resolution" },
            },
          },
        },
      });
      if (!blocked.ok) throw Error("expected local fixture line");
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("MISHOP_PAYMENT_SIMULATION_ENABLED", "false");
      expect(
        await revalidateNativeCheckoutSnapshotDetailed({
          productId: 100,
          skuId: 1000,
          lineKey: blocked.line.lineKey,
          snapshot: blocked.line.snapshot,
        }),
      ).toEqual({ ok: false, reason: "unavailable" });
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("MISHOP_PAYMENT_SIMULATION_ENABLED", "true");
      for (const error of [
        new ProductionError("asset_missing", "source image resolution below print DPI"),
        new Error("production asset integrity failed"),
        new ProductionError("unsupported_design", "unknown"),
      ]) {
        spy.mockRejectedValueOnce(error);
        expect((await resolveNativeCheckoutSnapshotDetailed(request)).ok).toBe(false);
      }
    } finally {
      spy.mockRestore();
    }
    vi.mocked(readPublishedNativeRecord).mockResolvedValue({ ...published, current: false });
    expect(await nativeCheckoutReady(100, 1000)).toBe(false);
  } finally {
    vi.unstubAllEnvs();
    vi.mocked(readPublishedNativeRecord).mockReset();
  }
});

import { resolveSkuPrintRegions } from "./customization-checkout";
it("SKU dimensions override explicitly shared size, never borrow another SKU", () => {
  const shared = { artworkId: 1, widthMm: 40, heightMm: 30, dpi: 300 },
    skuA = { ...shared, skuId: 20, widthMm: 80 },
    skuB = { ...shared, skuId: 21, widthMm: 100 },
    other = { ...shared, skuId: 21, artworkId: 2 };
  const regions = [shared, skuA, skuB, other];
  expect(resolveSkuPrintRegions(regions, [1, 2], 20)).toEqual([
    { printAreaId: 1, widthMm: 80, heightMm: 30, dpi: 300 },
  ]);
  expect(resolveSkuPrintRegions(regions, [1, 2], 21)).toHaveLength(2);
  expect(resolveSkuPrintRegions(regions, [1], 22)).toEqual([
    { printAreaId: 1, widthMm: 40, heightMm: 30, dpi: 300 },
  ]);
  expect(resolveSkuPrintRegions([skuA, skuB], [1], 22)).toEqual([]);
  expect(() => resolveSkuPrintRegions([skuA, skuA], [1], 20)).toThrow("Duplicate");
});

import sharp from "sharp";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { describeNativeImage } from "@pod/rendering/mishop-adapter/image-scene";
import { normalizeBuyerUpload } from "./buyer-upload-image";
it.each([
  [2, "none"],
  [3, "none"],
  [2, "upload"],
  [3, "upload"],
  [3, "library"],
] as const)(
  "materializes verified private buyer mode %i (%s shape) with frozen SKU scope",
  async (type, shapeKind) => {
    const art = JSON.parse(JSON.stringify(fixture.campaign.products[0].printAreas[0].artwork));
    const layer = art.document.templates[0].layers.find(
      (l: { type: string }) => l.type === "image",
    );
    layer.url = "";
    layer.property = {
      individuation_image: { option: 3 },
      imageUpload: { type, requiredOn: true },
    };
    const shapeSource =
      shapeKind === "library"
        ? "/pod-shapes/1.svg"
        : "/api/customization/media/photo-memory-arch-mask";
    const shapeBytes =
      shapeKind === "library"
        ? readFileSync("public/pod-shapes/1.svg")
        : Buffer.from(
            unzipSync(readFileSync("src/customization/builtin-templates/photo-memory.zip"))[
              "assets/77afb77175e2166a7fcb612235cd87396590884dfdfc2e584e07a60de58ad301"
            ],
          );
    const shapeMime = shapeKind === "library" ? "image/svg+xml" : "image/png";
    const shapeData = `data:${shapeMime};base64,${shapeBytes.toString("base64")}`;
    if (shapeKind !== "none")
      layer.property.imageUpload.customShape =
        shapeKind === "library"
          ? { enabled: true, type: 1, libraryShapeUrl: shapeSource }
          : { enabled: true, type: 2, uploadShapeUrl: shapeSource };
    const shared = {
      ...layer,
      id: 4,
      layer_id: 4,
      index_layer: 4,
      property: { individuation_image: { option: 4 }, anotherLayer: { layer: 3 } },
      tools: { ...layer.tools, left: 20, top: 35, width: 80, height: 120, angle: 33 },
    };
    art.document.templates = [
      { ...art.document.templates[0], layers: type === 3 ? [layer, shared] : [layer] },
    ];
    art.resources = [];
    const prepared = await prepareRichNativePreview({
      connection: {
        execute: vi.fn(async (sql: string) => {
          if (shapeKind === "upload" && sql.includes("OCTET_LENGTH"))
            return [[{ mime: shapeMime, size: shapeBytes.length }]];
          if (shapeKind === "upload" && sql.includes("SELECT mime,bytes"))
            return [[{ mime: shapeMime, bytes: shapeBytes }]];
          return [[]];
        }),
      } as unknown as PoolConnection,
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
    const snapshot = prepared.snapshot,
      uploadId = "ab".repeat(16);
    const original = await sharp({
      create: { width: 500, height: 500, channels: 3, background: "#fa8000" },
    })
      .jpeg()
      .toBuffer();
    const placement = { left: -10.5, top: 25.75, width: 220, height: 220, angle: 17 };
    const normalized = await normalizeBuyerUpload(
      original,
      type === 3
        ? undefined
        : {
            left: 10,
            top: 10,
            width: 400,
            height: 400,
          },
    );
    const upload = {
      uploadId,
      productId: 100,
      skuId: 1000,
      designRevision: snapshot.digest,
      artworkId: art.id,
      templateId: 1,
      layerId: 3,
      originalSha256: normalized.originalSha256,
      printSha256: normalized.printSha256,
      width: normalized.width,
      height: normalized.height,
    };
    const selection = {
      version: 1,
      campaignId: 100,
      podProductId: 100,
      designRevision: snapshot.digest,
      designs: [
        {
          artworkId: art.id,
          templateId: 1,
          answers: [
            {
              layerId: 3,
              layerType: "image",
              value: type === 3 ? { uploadId, placement } : { uploadId },
            },
          ],
        },
      ],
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
    const line = buildNativeCheckoutLine(snapshot, profile, 1000, selection, undefined, [upload]);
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
      selectionDigest: nativeDigest(selection),
      snapshotDigest: line.lineKey,
    };
    const reader = vi.fn(async () => normalized.printBytes);
    const plan = await materializeNativePrintPlan(
      event,
      line.snapshot,
      async (artifact, key) => {
        expect(shapeKind).not.toBe("none");
        expect(artifact.assets.find((asset) => asset.publicKey === key)?.source).toBe(shapeSource);
        return { bytes: shapeBytes, mime: shapeMime };
      },
      reader,
    );
    if (shapeKind !== "none") {
      for (const printed of plan.regions[0].layers) {
        const shape = printed.property.imageUpload?.customShape;
        expect(shape?.enabled).toBe(true);
        expect(shape?.type === 1 ? shape.libraryShapeUrl : shape?.uploadShapeUrl).toBe(shapeData);
        expect(describeNativeImage(printed, { layers: plan.regions[0].layers })?.mask?.url).toBe(
          shapeData,
        );
      }
    }
    if (type === 3) {
      const printed = plan.regions[0].layers[0];
      expect(printed.tools).toMatchObject({
        __width: 220,
        __height: 220,
        __left: -10.5,
        __top: 25.75,
        __angle: 17,
        width: layer.tools.width,
        height: layer.tools.height,
      });
      expect(printed.property.imageUpload?.type).toBe(3);
      const preview = {
        ...layer,
        url: printed.url,
        property: printed.property,
        tools: {
          ...layer.tools,
          __left: placement.left,
          __top: placement.top,
          __width: placement.width,
          __height: placement.height,
          __angle: placement.angle,
        },
      };
      const target = { ...shared, __image_updated: true };
      for (const [index, input] of [preview, target].entries()) {
        const expected = describeNativeImage(input, { layers: [preview, target] });
        const actual = describeNativeImage(plan.regions[0].layers[index], {
          layers: plan.regions[0].layers,
        });
        expect(expected?.contentRect).toBeDefined();
        expect(actual?.mask).toEqual(expected?.mask);
        expect(actual?.rect).toEqual(expected?.rect);
        for (const k of ["width", "height", "left", "top", "angle"] as const)
          expect(actual?.contentRect?.[k]).toBeCloseTo(expected!.contentRect![k], 8);
      }
      const tampered = structuredClone(line.snapshot);
      Object.assign(
        (tampered.production as typeof line.snapshot.production & { selection: typeof selection })
          .selection.designs[0].answers[0].value,
        { placement: { ...placement, angle: 45 } },
      );
      expect(() => readNativeCheckoutProduction(tampered)).toThrow();
    }
    expect(reader).toHaveBeenCalledWith(upload, { orderId: 1, orderItemId: 2 });
    expect(JSON.stringify(plan)).toContain(normalized.printBytes.toString("base64"));
    await expect(
      materializeNativePrintPlan(
        event,
        line.snapshot,
        async () => {
          throw Error("no public assets");
        },
        async () => Buffer.from("tampered"),
      ),
    ).rejects.toThrow();
  },
);

import { nativePrintDiagnostic } from "./customization-checkout";
import { ProductionError } from "@pod/server/production/plan";
it("safe print diagnostics preserve known reason and numeric layer context, never arbitrary exception content", () => {
  const e = new ProductionError(
    "unsupported_design",
    "nested groups need a production transform verifier",
  );
  e.artworkId = 1060;
  e.templateId = 1;
  e.layerId = 4;
  expect(nativePrintDiagnostic(e)).toBe("nested_groups artworkId=1060 templateId=1 layerId=4");
  expect(nativePrintDiagnostic(new Error("private token or buyer answer"))).toBe("unknown");
});

it("accepts only a current published SKU in production and freezes material for manual work without a print profile", async () => {
  const { snapshot, raw, profile } = await synthetic();
  for (const [key, value] of Object.entries({
    NODE_ENV: "production",
    AUTH_URL: "https://shop.example.invalid",
    MISHOP_NATIVE_CHECKOUT_ENABLED: "true",
    MISHOP_NATIVE_CHECKOUT_TEST: "0",
    MISHOP_PAYMENT_SIMULATION_ENABLED: "false",
  }))
    vi.stubEnv(key, value);
  const record = {
    product: snapshot.product,
    revision: 1,
    publishedRevision: 1,
    current: true,
    skuScope: [{ skuId: 1000, attributeRevision: 1 }],
    designs: [],
    preview: snapshot,
    presentation: emptyPresentation(),
    mockupAssets: [],
  };
  try {
    vi.mocked(readPublishedNativeRecord).mockResolvedValue(record);
    const request = { productId: 100, skuId: 1000, revision: snapshot.digest, selection: raw };
    expect(await nativeCheckoutReady(100, 1000)).toBe(true);
    const line = await resolveNativeCheckoutSnapshot(request);
    expect(line?.snapshot.production).toMatchObject({
      fulfillment: "manual",
      profile: null,
      artifact: { digest: snapshot.digest },
    });
    expect(line?.snapshot.production).not.toHaveProperty("localTest");
    expect(isManualNativeOrderLine(line?.lineKey, line?.snapshot, 100, 1000)).toBe(true);
    expect(isManualNativeOrderLine(line?.lineKey, line?.snapshot, 100, 1001)).toBe(false);
    expect(isManualNativeOrderLine("a".repeat(64), line?.snapshot, 100, 1000)).toBe(false);
    expect(await resolveNativeCheckoutSnapshot({ ...request, skuId: 1001 })).toBeNull();
    expect(
      await resolveNativeCheckoutSnapshot({ ...request, selection: { ...raw, designs: [] } }),
    ).toBeNull();
    vi.mocked(readPublishedNativeRecord).mockResolvedValue({
      ...record,
      presentation: {
        ...record.presentation,
        regions: profile.regions.map(({ printAreaId, ...region }) => ({
          ...region,
          artworkId: printAreaId,
        })),
      },
    });
    const printable = await resolveNativeCheckoutSnapshot(request);
    expect(printable?.snapshot.production?.profile).toEqual(profile);
    const materialize = vi.spyOn(printModule, "materializeNativePrintPlan");
    try {
      materialize.mockRejectedValueOnce(
        new ProductionError("unsupported_design", "source image resolution below print DPI"),
      );
      expect(
        (await resolveNativeCheckoutSnapshot(request))?.snapshot.production?.manualPrintIssue,
      ).toBe("source_resolution");
      materialize.mockRejectedValueOnce(new Error("production asset integrity failed"));
      expect(await resolveNativeCheckoutSnapshot(request)).toBeNull();
    } finally {
      materialize.mockRestore();
    }
    vi.mocked(readPublishedNativeRecord).mockResolvedValue({ ...record, current: false });
    expect(await resolveNativeCheckoutSnapshot(request)).toBeNull();
  } finally {
    vi.unstubAllEnvs();
    vi.mocked(readPublishedNativeRecord).mockReset();
  }
});
