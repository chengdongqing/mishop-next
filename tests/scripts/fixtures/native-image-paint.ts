import {
  describeNativeImage,
  prepareNativeColorPaint,
  prepareNativeImagePaint,
  prepareNativeRepositionPaint,
} from "@pod/components/ArtworkCanvas/native-image-paint";
import { uploadRepositionToWorld } from "@pod/utils/artwork/imageLayerUtils";
import { ImageLayerOption, ImageTextDirection, LayerType } from "@pod/enums/layer";
import type { IArtworkLayer, IArtworkLayerProperty, MapOption } from "@pod/types/artwork";

// The authored assets are raster files; no SVG elements are needed even in
// preparation, including the alpha-mask/crop path.
function asset(draw: (ctx: CanvasRenderingContext2D) => void) {
  const source = document.createElement("canvas");
  source.width = source.height = 80;
  draw(source.getContext("2d")!);
  return source.toDataURL();
}
const picture = asset((ctx) => {
  ctx.fillStyle = "#ff8800";
  ctx.fillRect(0, 0, 40, 80);
  ctx.fillStyle = "#0055ff";
  ctx.fillRect(40, 0, 40, 80);
});
const mask = asset((ctx) => {
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.arc(40, 40, 32, 0, 2 * Math.PI);
  ctx.fill();
});
const marker = asset((ctx) => {
  ctx.fillStyle = "#00ff00";
  ctx.fillRect(0, 0, 80, 80);
});
const red = asset((ctx) => {
  ctx.fillStyle = "#f00";
  ctx.fillRect(0, 0, 80, 80);
});
function layer(
  id: number,
  property: Partial<IArtworkLayerProperty> = {},
  tools: Partial<IArtworkLayer["tools"]> = {},
  url = picture,
): IArtworkLayer {
  return {
    id,
    layer_id: id,
    title: `Layer ${id}`,
    index_layer: id,
    index_preview: id,
    pid: 0,
    visible: true,
    selectable: true,
    type: LayerType.IMAGE,
    url,
    property,
    tools: { left: 20, top: 20, width: 80, height: 80, angle: 0, ...tools },
  };
}
const canvas = document.createElement("canvas");
canvas.width = 240;
canvas.height = 180;
document.body.append(canvas);
const ctx = canvas.getContext("2d")!;
let svgCreates = 0;
let svgBlobs = 0;
const create = document.createElementNS.bind(document);
document.createElementNS = ((...args: Parameters<typeof document.createElementNS>) => {
  if (args[0] === "http://www.w3.org/2000/svg") svgCreates++;
  return create(...args);
}) as typeof document.createElementNS;
const objectURL = URL.createObjectURL;
URL.createObjectURL = function (object) {
  if (object instanceof Blob && object.type.includes("svg")) svgBlobs++;
  return objectURL.call(URL, object);
};
const uploadProperty: Partial<IArtworkLayerProperty> = {
  individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
  imageUpload: { type: 3, customShape: { enabled: true, type: 1, libraryShapeUrl: mask } },
};
const mapProperty: Partial<IArtworkLayerProperty> = {
  individuation_image: { option: ImageLayerOption.MAP },
  map: {
    snapshot: picture,
    showMarker: true,
    markerIcon: marker,
    markerWidth: 185,
    markerHeight: 185,
    aspectRatio: 1,
    __place: { markerPixelPos: { x: 555, y: 555 } as MapOption["__place"]["markerPixelPos"] },
  },
};
const draw = async (name: string) => {
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (name === "editor") {
    const l = layer(1, uploadProperty, { opacity: 0.5, flipX: true });
    (
      await prepareNativeImagePaint(l, {
        mode: "editor",
        cachedRect: { ...l.tools, left: 50, top: 40 },
      })
    ).draw(ctx);
  } else if (name === "reposition") {
    const l = layer(2, uploadProperty, {
      __width: 120,
      __height: 120,
      __left: 0,
      __top: 0,
      __angle: 0,
    });
    (await prepareNativeImagePaint(l)).draw(ctx);
  } else if (name === "shadow") {
    const l = layer(3, uploadProperty, {
      shadowEnabled: true,
      shadowColor: "#ff0000",
      shadowLighting: { angle: 180.0, elevation: 45, power: 100, distance: Math.hypot(12, 0) },
      shadowBlur: 0,
    });
    (await prepareNativeImagePaint(l)).draw(ctx);
  } else if (name === "map") {
    const src = layer(4, mapProperty, {}, mask);
    const l = layer(
      5,
      { individuation_image: { option: ImageLayerOption.SHARE_LAYER }, anotherLayer: { layer: 4 } },
      { opacity: 0.5 },
    );
    (await prepareNativeImagePaint(l, { layers: [src, l] })).draw(ctx);
  } else if (name === "text") {
    const l = layer(
      6,
      {
        individuation_image: { option: ImageLayerOption.IMAGE_TEXT },
        imageText: { __char_urls: [red, marker], direction: ImageTextDirection.LTR, spacing: -10 },
      },
      { width: 40, height: 40 },
    );
    (await prepareNativeImagePaint(l)).draw(ctx);
  } else if (name === "color") {
    const l = layer(7, {}, { fill: "#aa00cc", originX: "center", originY: "center" });
    prepareNativeColorPaint(l, {
      mode: "editor",
      cachedRect: { ...l.tools, left: 100, top: 60, width: 40, height: 20, angle: 90 },
    }).draw(ctx);
  } else if (name === "overlay") {
    const rect = {
      width: 40,
      height: 60,
      left: 80,
      top: 80,
      angle: 90,
      originX: "center" as const,
      originY: "center" as const,
    };
    (
      await prepareNativeRepositionPaint(
        { key: "x", layerId: 7, categoryId: 1, isGroup: false, clipartUrl: picture, zIndex: 1 },
        rect,
      )
    ).draw(ctx);
  } else if (name === "rectangular") {
    const l = layer(
      8,
      { individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO }, imageUpload: { type: 3 } },
      { __width: 120, __height: 120, __left: 0, __top: 0 },
    );
    (await prepareNativeImagePaint(l)).draw(ctx);
  } else if (name === "sharedReposition") {
    const property: Partial<IArtworkLayerProperty> = {
      individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
      imageUpload: { type: 3 },
    };
    // Same crop, distinct frame positions and angles. The stale B fields must not influence it.
    const a = layer(11, property, { left: 15, top: 50, width: 60, height: 60, angle: 90 });
    const world = uploadRepositionToWorld(a.tools, {
      left: -30,
      top: -10,
      width: 100,
      height: 100,
      angle: 18,
    });
    Object.assign(a.tools, {
      __left: world.left,
      __top: world.top,
      __width: world.width,
      __height: world.height,
      __angle: world.angle,
    });
    const b = layer(
      12,
      {
        individuation_image: { option: ImageLayerOption.SHARE_LAYER },
        anotherLayer: { layer: 11 },
      },
      {
        left: 150,
        top: 50,
        width: 60,
        height: 60,
        angle: -90,
        __width: 600,
        __height: 600,
        __left: 999,
        __top: 999,
        __angle: 75,
      },
    );
    b.__image_updated = true;
    for (const l of [a, b]) (await prepareNativeImagePaint(l, { layers: [a, b] })).draw(ctx);
  } else if (name === "sharedClip") {
    const src = layer(
      9,
      { individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO }, imageUpload: { type: 2 } },
      { width: 60, height: 120 },
    );
    const l = layer(
      10,
      { individuation_image: { option: ImageLayerOption.SHARE_LAYER }, anotherLayer: { layer: 9 } },
      { width: 40, height: 40 },
    );
    l.__image_updated = true;
    const scene = describeNativeImage(l, { layers: [src, l] });
    if (!scene?.items[0].clip) throw Error("Shared photo clip not described");
    (await prepareNativeImagePaint(l, { layers: [src, l] })).draw(ctx);
  }
};
Object.assign(window, {
  nativeImageTest: {
    draw,
    counters: () => ({ svgCreates, svgBlobs }),
    pixel: (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data),
  },
});
