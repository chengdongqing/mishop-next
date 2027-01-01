import { createCampaignImage } from "@pod/utils/campaign/createCampaignImage";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { ICampaignLayer, ICampaignProductImage } from "@pod/types/campaign";
import { LayerType } from "@pod/enums/layer";
import {
  identityMockupPerspective,
  mockupHomography,
  projectMockupPoint,
} from "@/modules/customization/native-mockup-perspective";

const artwork = { id: 1, width: 100, high: 80, plan_config: {} } as IArtwork;
const quadrants = [
  ["#f00", 0, 0],
  ["#0f0", 50, 0],
  ["#00f", 0, 40],
  ["#ff0", 50, 40],
] as const;
const layers: IArtworkLayer[] = quadrants.map(([fill, left, top], index) => ({
  id: index + 1,
  layer_id: index + 1,
  index_layer: index + 1,
  index_preview: index + 1,
  title: `Color ${index}`,
  visible: true,
  selectable: true,
  pid: 0,
  property: {},
  type: LayerType.COLOR,
  tools: { left, top, width: 50, height: 40, angle: 0, fill },
}));
const blank = document.createElement("canvas");
blank.width = 360;
blank.height = 260;
const overlay = document.createElement("canvas");
overlay.width = 80;
overlay.height = 60;
const oc = overlay.getContext("2d")!;
oc.fillStyle = "#f0f";
oc.fillRect(0, 0, 40, 60);
oc.fillStyle = "#0ff";
oc.fillRect(40, 0, 40, 60);
const overlayUrl = overlay.toDataURL();
const productImageUrl = blank.toDataURL();
const projection = {
  tl: { x: -5, y: 8 },
  tr: { x: 110, y: -6 },
  br: { x: 85, y: 92 },
  bl: { x: 8, y: 72 },
};
const overlayProjection = {
  tl: { x: 8, y: 0 },
  tr: { x: 88, y: -5 },
  br: { x: 75, y: 68 },
  bl: { x: 0, y: 55 },
};
const modelLayer: ICampaignLayer = {
  id: 1,
  type: "print",
  artwork_id: 1,
  title: "Projected print",
  visible: true,
  url: "",
  opacity: 1,
  rect: { left: 50, top: 50, width: 100, height: 80, angle: 25 },
  mask_enabled: true,
  mask_position: { left: 10, top: 5, width: 80, height: 60 },
  perspective_enabled: true,
  perspective_transform: projection,
};
const imageLayer: ICampaignLayer = {
  id: 2,
  type: "image",
  title: "Projected overlay",
  visible: true,
  url: overlayUrl,
  opacity: 0.5,
  rect: {
    left: 290,
    top: 90,
    width: 80,
    height: 60,
    angle: -15,
    originX: "center",
    originY: "center",
  },
  mask_enabled: true,
  mask_position: { left: 5, top: 5, width: 65, height: 50 },
  perspective_enabled: true,
  perspective_transform: overlayProjection,
};
const flatProjection: ICampaignLayer = {
  ...modelLayer,
  id: 3,
  title: "Aspect ratio meet",
  rect: { left: 40, top: 165, width: 140, height: 80, angle: 0 },
  perspective_transform: identityMockupPerspective(140, 80),
  mask_enabled: false,
};
function projectSample(layer: ICampaignLayer, x: number, y: number) {
  const r = layer.rect;
  const point = projectMockupPoint(
    mockupHomography(r.width, r.height, layer.perspective_transform!),
    { x, y },
  );
  const px = point.x - r.width / 2,
    py = point.y - r.height / 2;
  const angle = (r.angle * Math.PI) / 180;
  const cx = r.left + (r.originX === "center" ? 0 : r.width / 2);
  const cy = r.top + (r.originY === "center" ? 0 : r.height / 2);
  return {
    x: Math.floor(cx + px * Math.cos(angle) - py * Math.sin(angle)),
    y: Math.floor(cy + px * Math.sin(angle) + py * Math.cos(angle)),
  };
}
export async function testCampaignPerspective() {
  let svgCreates = 0,
    svgBlobs = 0,
    gpuDraws = 0,
    webglRequests = 0;
  const createElementNS = document.createElementNS.bind(document);
  document.createElementNS = ((...args: Parameters<typeof document.createElementNS>) => {
    if (args[0] === "http://www.w3.org/2000/svg") svgCreates++;
    return createElementNS(...args);
  }) as typeof document.createElementNS;
  const createObjectURL = URL.createObjectURL;
  URL.createObjectURL = function (source) {
    if (source instanceof Blob && source.type.includes("svg")) svgBlobs++;
    return createObjectURL.call(URL, source);
  };
  const drawArrays = WebGLRenderingContext.prototype.drawArrays;
  WebGLRenderingContext.prototype.drawArrays = function (...args) {
    gpuDraws++;
    Reflect.apply(drawArrays, this, args);
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    type: string,
    ...args: unknown[]
  ) {
    if (type === "webgl") webglRequests++;
    return Reflect.apply(getContext, this, [type, ...args]);
  } as typeof getContext;
  const projectLayers = [
    imageLayer,
    flatProjection,
    modelLayer,
    { ...imageLayer, id: 4, opacity: 0 },
    { ...imageLayer, id: 5, visible: false },
  ];
  const productImage: ICampaignProductImage = {
    id: 1,
    image_url: productImageUrl,
    layers: projectLayers,
  };
  try {
    const before = JSON.stringify(projectLayers);
    const result = await createCampaignImage({
      artworks: [artwork],
      layers: { 1: layers },
      formGroups: { 1: [] },
      productImage,
      engine: "canvas",
      quality: 1,
    });
    const bitmap = await createImageBitmap(result.campaign);
    const canv = document.createElement("canvas");
    canv.width = bitmap.width;
    canv.height = bitmap.height;
    const ctx = canv.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const sample = (layer: ICampaignLayer, x: number, y: number) => {
      const p = projectSample(layer, x, y);
      return Array.from(ctx.getImageData(p.x, p.y, 1, 1).data);
    };
    return {
      dims: [canv.width, canv.height],
      gpuDraws,
      webglRequests,
      svgCreates,
      svgBlobs,
      unchanged: before === JSON.stringify(projectLayers),
      quadrants: [
        sample(modelLayer, 20, 20),
        sample(modelLayer, 70, 20),
        sample(modelLayer, 20, 55),
        sample(modelLayer, 70, 55),
      ],
      outsideMask: [
        sample(modelLayer, 2, 25),
        sample(modelLayer, 98, 25),
        sample(modelLayer, 60, 75),
      ],
      overlay: [
        sample(imageLayer, 20, 25),
        sample(imageLayer, 60, 25),
        sample(imageLayer, 2, 25),
        sample(imageLayer, 77, 25),
      ],
      meet: [
        sample(flatProjection, 10, 20),
        sample(flatProjection, 35, 20),
        sample(flatProjection, 125, 20),
      ],
    };
  } finally {
    document.createElementNS = createElementNS;
    URL.createObjectURL = createObjectURL;
    WebGLRenderingContext.prototype.drawArrays = drawArrays;
    HTMLCanvasElement.prototype.getContext = getContext;
  }
}
declare global {
  interface Window {
    testCampaignPerspective: typeof testCampaignPerspective;
  }
}
window.testCampaignPerspective = testCampaignPerspective;
