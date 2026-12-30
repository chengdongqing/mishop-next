import { readFileSync } from "node:fs";
import fixture from "@/docs/examples/pod-runtime-rich-fixture.json";
import type {
  PodRuntimeArtifact,
  RuntimeSelection,
  RuntimeValidation,
} from "@pod/contracts/api/pod-runtime";
import type { LoadedAsset } from "@pod/server/production/plan";
import { digest, type Data, type OrderPaidEvent } from "@pod/server/production/protocol";
import sharp from "sharp";
export async function syntheticStaticParityFixture() {
  const artifact = structuredClone(fixture) as unknown as PodRuntimeArtifact;
  const area = artifact.campaign.products[0].printAreas[0],
    art = area.artwork!;
  const template = (art.document.templates as unknown as Array<Data>)[0];
  const fontSource = "/api/customization/media/approved-geist",
    imageSource = "/api/customization/media/approved-raster";
  const font = readFileSync("node_modules/next/dist/next-devtools/server/font/geist-latin.woff2");
  const raster = await sharp({
    create: { width: 256, height: 256, channels: 4, background: "#e14a59" },
  })
    .png()
    .toBuffer();
  const assets = new Map<string, LoadedAsset>([
    [
      fontSource,
      {
        data: "data:font/woff2;base64," + font.toString("base64"),
        mime: "font/woff2",
        sha256: digest(font),
      },
    ],
    [
      imageSource,
      {
        data: "data:image/png;base64," + raster.toString("base64"),
        mime: "image/png",
        sha256: digest(raster),
        width: 256,
        height: 256,
      },
    ],
  ]);
  const base = (id: number, type: string, tools: Data, property: Data = {}, pid = 0) => ({
    id,
    layer_id: id,
    type,
    title: "Synthetic " + id,
    pid,
    index_layer: id,
    index_preview: id,
    selectable: true,
    visible: true,
    tools: {
      left: 40,
      top: 40,
      width: 160,
      height: 100,
      angle: 0,
      originX: "left",
      originY: "top",
      ...tools,
    } as Data,
    property,
  });
  const textTools = {
    fontFamily: "Geist",
    fontUrl: fontSource,
    fontSize: 24,
    fontType: 2,
    text: "Café",
    fill: "#202020",
    textAlign: "center",
    originX: "center",
    originY: "center",
  };
  const layers = [
    base(10, "group", {}),
    base(
      11,
      "text",
      {
        ...textTools,
        left: 110,
        top: 60,
        curveEnable: true,
        curveRadius: 40,
        strokeEnable: true,
        stroke: "#101010",
        strokeWidth: 2,
      },
      { base_text: { text: "Café", option: 1 } },
      10,
    ),
    base(
      12,
      "text",
      { ...textTools, left: 100, top: 120, skewEnable: true, skewX: 10, skewY: -4 },
      { base_text: { text: "Café", option: 1 } },
      10,
    ),
    base(
      13,
      "paragraph",
      {
        ...textTools,
        left: 30,
        top: 150,
        width: 200,
        height: 110,
        text: "Crème\nLatin text",
        lineHeight: 1.5,
      },
      { base_paragraph: { text: "Crème\nLatin text" } },
      10,
    ),
    base(
      21,
      "image",
      {
        left: 180,
        top: 40,
        width: 120,
        height: 120,
        flipX: true,
        clipart_reposition: { width: 100, height: 100, left: 10, top: 5, angle: 4 },
      },
      {
        individuation_image: { option: 1 },
        clipart: { category: { valueCategoryId: 31, valueDefault: 32 } },
      },
    ),
    base(
      22,
      "image",
      { left: 280, top: 110, width: 80, height: 80 },
      { individuation_image: { option: 4 }, anotherLayer: { layer: 21 } },
    ),
  ];
  layers[4] = Object.assign(layers[4], { url: imageSource });
  layers[5] = Object.assign(layers[5], { url: imageSource });
  template.layers = layers;
  art.resources = [
    {
      id: 31,
      list: [{ id: 32, image_url: imageSource, width: 256, height: 256, relation_id: 33 }],
    },
  ] as never;
  const selection = {
    version: 1,
    campaignId: artifact.campaignId,
    podProductId: artifact.podProductId,
    designRevision: artifact.designRevision,
    designs: [{ artworkId: art.id, templateId: Number(template.id), answers: [] }],
  } as RuntimeSelection;
  const validation: RuntimeValidation = {
    ok: true,
    previewOnly: true,
    designs: [
      {
        artworkId: art.id,
        templateId: Number(template.id),
        activeFormLayerIds: [],
        visibleCanvasLayerIds: [11, 12, 13, 21, 22],
      },
    ],
  };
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
    campaignId: artifact.campaignId,
    podProductId: artifact.podProductId,
    designRevision: artifact.designRevision,
    customizationId: "a".repeat(48),
    selectionDigest: "b".repeat(64),
    snapshotDigest: "c".repeat(64),
  };
  const profile = {
    v: 1,
    designRevision: event.designRevision,
    regions: [{ printAreaId: area.id, widthMm: (400 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
  };
  return { artifact, selection, validation, event, profile, assets, layers };
}
