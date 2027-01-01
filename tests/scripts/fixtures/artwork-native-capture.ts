import createArtworkCanvas, { createArtworkImage } from "@pod/utils/artwork/createArtworkCanvas";
import createArtworkBlob from "@pod/utils/artwork/createArtworkImage";
import { createCampaignImage } from "@pod/utils/campaign/createCampaignImage";
import type { ICampaignProductImage } from "@pod/types/campaign";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";

const artwork = { id: 1, width: 320, high: 240, plan_config: {} } as IArtwork;
const asset = document.createElement("canvas");
asset.width = asset.height = 40;
const ac = asset.getContext("2d")!;
ac.fillStyle = "#00dd00";
ac.fillRect(0, 0, 40, 40);
const url = asset.toDataURL("image/png");
function layer(
  id: number,
  type: LayerType,
  options: Partial<IArtworkLayer> = {},
  tools: Partial<IArtworkLayer["tools"]> = {},
): IArtworkLayer {
  return {
    id,
    layer_id: id,
    title: `Layer ${id}`,
    index_layer: id,
    index_preview: id,
    visible: true,
    selectable: true,
    pid: 0,
    type,
    property: {},
    ...options,
    tools: {
      left: 10,
      top: 10,
      width: 80,
      height: 80,
      angle: 0,
      originX: "left",
      originY: "top",
      ...tools,
    },
  };
}
const layers = [
  // Input intentionally unordered; image must paint over red base.
  layer(2, LayerType.IMAGE, { url }, { left: 30, top: 30 }),
  layer(1, LayerType.COLOR, {}, { fill: "#f00", width: 100, height: 100 }),
  layer(
    3,
    LayerType.TEXT,
    { property: { base_text: { backgroundEnabled: true, backgroundUrl: url } } },
    {
      left: 170,
      top: 70,
      width: 150,
      height: 60,
      text: "Texture",
      fontFamily: "Arial",
      fontSize: 32,
      textAlign: "center",
      fill: "transparent",
    },
  ),
  layer(
    4,
    LayerType.IMAGE,
    {
      url,
      property: { individuation_image: { option: ImageLayerOption.NO, renderToCanvas: false } },
    },
    { left: 190, top: 130 },
  ),
  layer(5, LayerType.IMAGE, { visible: false, url: "data:image/png;base64,eA==" }),
];
function inspect(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const sample = (x: number, y: number) =>
    Array.from(
      ctx.getImageData(
        Math.floor((x * canvas.width) / artwork.width),
        Math.floor((y * canvas.height) / artwork.high),
        1,
        1,
      ).data,
    );
  const texture = ctx.getImageData(
    Math.floor((canvas.width * 110) / 320),
    Math.floor((canvas.height * 45) / 240),
    Math.floor((canvas.width * 130) / 320),
    Math.floor((canvas.height * 50) / 240),
  ).data;
  let texturePixels = 0;
  for (let i = 0; i < texture.length; i += 4)
    if (texture[i + 1] > 180 && texture[i] < 50 && texture[i + 3] > 50) texturePixels++;
  return {
    width: canvas.width,
    height: canvas.height,
    red: sample(15, 15),
    green: sample(50, 50),
    excluded: sample(220, 170),
    texturePixels,
  };
}
export async function runCapture() {
  const svgNamespace = "http://www.w3.org/2000/svg";
  let svgCreates = 0,
    svgBlobs = 0;
  const originalCreate = document.createElementNS.bind(document);
  document.createElementNS = ((...args: Parameters<typeof document.createElementNS>) => {
    if (args[0] === svgNamespace) svgCreates++;
    return originalCreate(...args);
  }) as typeof document.createElementNS;
  const originalURL = URL.createObjectURL;
  URL.createObjectURL = (object) => {
    if (object instanceof Blob && object.type.includes("svg")) svgBlobs++;
    return originalURL.call(URL, object);
  };
  const props = {
    artwork,
    layers,
    formGroups: [],
    engine: "canvas" as const,
    strictAssets: true,
    isApplyRenderToCanvas: true,
    rasterScale: 2,
  };
  const before = JSON.stringify(layers);
  const canvas = await createArtworkCanvas(props);
  const inspected = inspect(canvas);
  const result = await createArtworkBlob({ ...props, createThumbnail: true });
  const blobImage = await createImageBitmap(result.original);
  const thumbnail = await createImageBitmap(result.thumbnail!);
  const dimensions = [blobImage.width, blobImage.height, thumbnail.width, thumbnail.height];
  blobImage.close();
  thumbnail.close();
  const emittedImage = await createArtworkImage(props);
  const imageDimensions = [emittedImage.naturalWidth, emittedImage.naturalHeight];
  const rejected: string[] = [];
  for (const [name, badLayer] of [
    ["image", layer(6, LayerType.IMAGE, { url: "data:image/png;base64,eA==" })],
    [
      "font",
      layer(
        6,
        LayerType.TEXT,
        {},
        {
          text: "Bad font",
          fontFamily: "MissingFont",
          fontUrl: "data:font/woff2;base64,eA==",
          fontSize: 20,
        },
      ),
    ],
    [
      "texture",
      layer(
        6,
        LayerType.TEXT,
        {
          property: {
            base_text: { backgroundEnabled: true, backgroundUrl: "data:image/png;base64,eA==" },
          },
        },
        { text: "Bad texture", fontFamily: "Arial", fontSize: 20 },
      ),
    ],
  ] as const) {
    try {
      await createArtworkCanvas({ ...props, layers: [badLayer] });
    } catch {
      rejected.push(name);
    }
  }
  const model = document.createElement("canvas");
  model.width = artwork.width;
  model.height = artwork.high;
  const productImage = {
    image_url: model.toDataURL(),
    layers: [
      {
        type: "print",
        artwork_id: 1,
        opacity: 1,
        rect: { left: 0, top: 0, width: 320, height: 240, angle: 0 },
      },
    ],
  } as ICampaignProductImage;
  const campaign = await createCampaignImage({
    artworks: [artwork],
    layers: { 1: layers.slice(0, 2) },
    formGroups: { 1: [] },
    productImage,
    engine: "canvas",
    quality: 1,
  });
  const modelBitmap = await createImageBitmap(campaign.campaign);
  model.getContext("2d")!.drawImage(modelBitmap, 0, 0);
  modelBitmap.close();
  const campaignMode = {
    pixels: inspect(model),
    nativeRaster: campaign.artworks[1] instanceof HTMLCanvasElement,
  };
  const counters = { svgCreates, svgBlobs };
  const unchanged = before === JSON.stringify(layers);
  // Explicit SVG remains a supported distinct mode (no native-only fallback).
  const svg = await createArtworkCanvas({ ...props, engine: "svg", layers: layers.slice(0, 2) });
  const svgMode = {
    svgCreates: svgCreates - counters.svgCreates,
    svgBlobs: svgBlobs - counters.svgBlobs,
    pixels: inspect(svg),
  };
  document.createElementNS = originalCreate;
  URL.createObjectURL = originalURL;
  return {
    inspected,
    dimensions,
    imageDimensions,
    rejected,
    counters,
    unchanged,
    svgMode,
    campaignMode,
  };
}
declare global {
  interface Window {
    runCapture: typeof runCapture;
  }
}
window.runCapture = runCapture;
