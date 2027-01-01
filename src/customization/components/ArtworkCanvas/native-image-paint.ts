import { ImageLayerOption, ImageTextDirection } from "@pod/enums/layer";
import { ImageLayer } from "@pod/layers/image/ImageLayer";
import type { IArtworkLayer, IEditorClipartReposition, MapOption } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import {
  calculateRect,
  getUploadReposition,
  findSharedLayer,
  isCustomShapeEnabled,
  isRepositionEnabled,
} from "@pod/utils/artwork/imageLayerUtils";
import type { Lighting } from "@pod/utils/artwork/material";
import { shadowPaint } from "@pod/utils/artwork/shadow";
import { MapWidth } from "@pod/utils/mapbox";
import type { LayerPaint } from "./paint";

type Paint = (context: CanvasRenderingContext2D) => void;
type ImageLoader = (url: string) => Promise<HTMLImageElement>;
export interface NativeImageOptions {
  mode?: "editor" | "preview";
  layers?: IArtworkLayer[];
  sharedLayer?: IArtworkLayer;
  cachedRect?: BoundingRect | null;
  zoom?: number;
  light?: Lighting;
  borderedLayerId?: number;
  bordered?: boolean;
  loadImage?: ImageLoader;
}

type Placement = { left: number; top: number; width: number; height: number; angle: number };
type ImageItem = {
  url: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  clip?: { width: number; height: number };
};
type AlphaMask = { width: number; height: number; url?: string; padded?: boolean };
export interface NativeImageScene {
  rect: Placement;
  scaleX: number;
  scaleY: number;
  opacity: number;
  contentRect?: Placement;
  items: ImageItem[];
  mask?: AlphaMask;
  border?: { width: number; height: number };
  shadow?: ReturnType<typeof shadowPaint>;
}

function editorRect(
  layer: IArtworkLayer,
  cachedRect: BoundingRect | null,
  zoom: number,
): Placement {
  const { tools } = layer;
  const width = (cachedRect?.width ?? tools.width) * zoom;
  const height = (cachedRect?.height ?? tools.height) * zoom;
  return {
    width,
    height,
    left: (cachedRect?.left ?? tools.left) * zoom - (tools.originX === "center" ? width / 2 : 0),
    top: (cachedRect?.top ?? tools.top) * zoom - (tools.originY === "center" ? height / 2 : 0),
    angle: cachedRect?.angle ?? tools.angle,
  };
}

function marker(
  map: Partial<MapOption> | undefined,
  width: number,
  height: number,
  useLocation: boolean,
): ImageItem | undefined {
  if (!map?.showMarker || !map.markerWidth || !map.markerHeight) return;
  const widthRatio = width / MapWidth;
  const heightRatio = height / (MapWidth * (map.aspectRatio ?? 1));
  const point = useLocation ? map.__place?.markerPixelPos : undefined;
  const w = map.markerWidth * widthRatio;
  const h = map.markerHeight * heightRatio;
  return {
    url: map.markerIcon || ImageLayer.mapMarkerIcon,
    width: w,
    height: h,
    x: (point ? point.x * widthRatio : width / 2) - w / 2,
    y: (point ? point.y * heightRatio : height / 2) - h,
  };
}

function shapeUrl(layer: IArtworkLayer): string | undefined {
  if (layer.property.individuation_image?.option === ImageLayerOption.MAP) return layer.url;
  const shape = layer.property.imageUpload?.customShape;
  return shape?.type === 1 ? shape.libraryShapeUrl : shape?.uploadShapeUrl;
}

function imageUrl(layer: IArtworkLayer) {
  return layer.property.individuation_image?.option === ImageLayerOption.MAP
    ? layer.property.map?.snapshot
    : layer.url;
}

/** Derive drawing commands from the authored layer model, not from a hidden DOM tree.
 * Preview deliberately preserves the editor's historic distinctions for shared maps,
 * uploaded-photo crop rectangles and image text ordering. */
export function describeNativeImage(
  layer: IArtworkLayer,
  options: NativeImageOptions = {},
): NativeImageScene | undefined {
  const { tools, property } = layer;
  const editor = options.mode === "editor";
  const zoom = options.zoom ?? 1;
  const layers = options.layers ?? [];
  const isShared =
    property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
    !!property.anotherLayer?.layer;
  const sharedLayer = isShared
    ? (options.sharedLayer ?? findSharedLayer(layers, property))
    : undefined;
  const source = sharedLayer ?? layer;
  const sourceProperty = source.property;
  const isMap = sourceProperty.individuation_image?.option === ImageLayerOption.MAP;
  const url = editor
    ? layer.url &&
      (property.individuation_image?.option === ImageLayerOption.MAP
        ? (property.map?.snapshot ?? layer.url)
        : layer.url)
    : imageUrl(source);
  if (!url) return;
  const resolved = calculateRect(layer, layers);
  const rect = editor ? editorRect(layer, options.cachedRect ?? null, zoom) : { ...resolved };
  if (!editor && sharedLayer && isMap && tools.width && sharedLayer.tools.width) {
    const ratio = sharedLayer.tools.height / sharedLayer.tools.width;
    if (tools.height / tools.width !== ratio) rect.height = rect.width * ratio;
  }
  const { width, height, angle } = rect;
  if (
    ![width, height, rect.left, rect.top, angle].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  )
    return;
  const scene: NativeImageScene = {
    rect,
    scaleX: tools.flipX ? -1 : 1,
    scaleY: tools.flipY ? -1 : 1,
    opacity: Number.isFinite(tools.opacity) ? Math.min(1, Math.max(0, tools.opacity!)) : 1,
    items: [],
    shadow: tools.shadowEnabled
      ? shadowPaint(tools, options.light, 0, editor ? zoom : 1)
      : undefined,
  };
  if (editor) {
    // The artwork editor shows the design's original asset; the preview shows
    // the customer's repositioned upload or selected shared artwork.
    const editorUsesMask =
      (sourceProperty.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO &&
        isCustomShapeEnabled(sourceProperty)) ||
      property.individuation_image?.option === ImageLayerOption.MAP ||
      (sourceProperty.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
        sourceProperty.imageUpload?.type !== 1 &&
        !!sourceProperty.imageUpload?.customShape?.enabled &&
        !!shapeUrl(source));
    if (editorUsesMask) {
      const maskUrl =
        property.individuation_image?.option === ImageLayerOption.MAP
          ? layer.url
          : shapeUrl(source);
      if (maskUrl) scene.mask = { width, height, url: maskUrl };
    }
    scene.items.push({ url, width, height, x: 0, y: 0 });
    if (property.individuation_image?.option === ImageLayerOption.MAP) {
      const pin = marker(sourceProperty.map, width, height, false);
      if (pin) scene.items.push(pin);
    }
    return scene;
  }

  const customShape = isCustomShapeEnabled(sourceProperty);
  const reposition = isRepositionEnabled(sourceProperty);
  if (customShape) {
    const maskUrl = shapeUrl(source);
    if (maskUrl)
      scene.mask = {
        width: isShared && sharedLayer && !isMap ? tools.width : width,
        height: isShared && sharedLayer && !isMap ? tools.height : height,
        url: maskUrl,
      };
  } else if (reposition) {
    // The original visible-area rect includes a one-pixel stroke as alpha.
    scene.mask = { width: tools.width ?? width, height: tools.height ?? height, padded: true };
  }
  const placement = reposition ? getUploadReposition(layer, source) : undefined;
  if (placement) scene.contentRect = placement;
  if (sourceProperty.individuation_image?.option === ImageLayerOption.IMAGE_TEXT) {
    const chars = sourceProperty.imageText;
    const urls = chars?.__char_urls ?? [];
    for (let i = urls.length - 1; i >= 0; i--) {
      const x = (tools.width + (chars?.spacing ?? 0)) * i;
      const y = (tools.height + (chars?.spacing ?? 0)) * i;
      scene.items.push({
        url: urls[i],
        width: tools.width,
        height: tools.height,
        x:
          chars?.direction === ImageTextDirection.LTR
            ? x
            : chars?.direction === ImageTextDirection.RTL
              ? -x
              : 0,
        y:
          chars?.direction === ImageTextDirection.TTB
            ? y
            : chars?.direction === ImageTextDirection.BTT
              ? -y
              : 0,
      });
    }
  } else {
    const clip =
      resolved.clipEnabled && (!isShared || !reposition)
        ? { width: isShared ? tools.width : width, height: isShared ? tools.height : height }
        : undefined;
    scene.items.push({
      url,
      x: 0,
      y: 0,
      width: placement?.width ?? (reposition ? width : (tools.__width ?? width)),
      height:
        placement?.height ??
        (reposition
          ? height
          : isShared
            ? sharedLayer?.property.individuation_image?.option !== ImageLayerOption.UPLOAD_PHOTO
              ? height
              : undefined
            : (tools.__height ?? height)),
      clip,
    });
  }
  if (isMap) {
    const pin = marker(sourceProperty.map, width, height, true);
    if (pin) scene.items.push(pin);
  }
  if (
    options.bordered ||
    options.borderedLayerId === layer.id ||
    (sharedLayer && options.borderedLayerId === sharedLayer.id)
  ) {
    scene.border = { width: tools.width, height: tools.height };
  }
  return scene;
}

// Keep decoded sources across scene replacement while dragging, and share them
// between the editor and preview. Bound retained pixels and entries, evict
// oldest completed assets, and never cache a failed decode.
const decoded = new Map<string, { promise: Promise<HTMLImageElement>; pixels: number }>();
function trimDecoded() {
  let pixels = Array.from(decoded.values()).reduce((sum, item) => sum + item.pixels, 0);
  for (const [key, item] of decoded) {
    if (pixels <= 24_000_000 && decoded.size <= 96) break;
    if (!item.pixels) continue;
    decoded.delete(key);
    pixels -= item.pixels;
  }
}
function defaultLoadImage(url: string): Promise<HTMLImageElement> {
  const cached = decoded.get(url);
  if (cached) {
    decoded.delete(url);
    decoded.set(url, cached);
    return cached.promise;
  }
  const image = new Image();
  image.src = url;
  const entry = {
    pixels: 0,
    promise: image.decode().then(
      () => {
        entry.pixels = image.naturalWidth * image.naturalHeight;
        trimDecoded();
        return image;
      },
      (error: unknown) => {
        if (decoded.get(url) === entry) decoded.delete(url);
        throw error;
      },
    ),
  };
  decoded.set(url, entry);
  trimDecoded();
  return entry.promise;
}

// Temporary masks/shadows are held at actual device resolution, not the
// authored (potentially huge print) size. Nested surfaces share a bounded pool.
const pool: HTMLCanvasElement[] = [];
function withScratch(
  ctx: CanvasRenderingContext2D,
  work: (buffer: HTMLCanvasElement, target: CanvasRenderingContext2D) => void,
) {
  const index = pool.findIndex(
    (buffer) => buffer.width === ctx.canvas.width && buffer.height === ctx.canvas.height,
  );
  const buffer =
    (index >= 0 ? pool.splice(index, 1)[0] : pool.pop()) ?? document.createElement("canvas");
  try {
    if (buffer.width !== ctx.canvas.width) buffer.width = ctx.canvas.width;
    if (buffer.height !== ctx.canvas.height) buffer.height = ctx.canvas.height;
    const target = buffer.getContext("2d")!;
    target.resetTransform();
    target.clearRect(0, 0, buffer.width, buffer.height);
    target.save();
    try {
      target.setTransform(ctx.getTransform());
      target.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
      target.imageSmoothingQuality = ctx.imageSmoothingQuality;
      work(buffer, target);
    } finally {
      target.restore();
    }
  } finally {
    const pixels = pool.reduce((n, element) => n + element.width * element.height, 0);
    if (pool.length < 3 && pixels + buffer.width * buffer.height <= 8_000_000) pool.push(buffer);
    else buffer.width = buffer.height = 0;
  }
}

function place(ctx: CanvasRenderingContext2D, rect: Placement, scaleX = 1, scaleY = 1) {
  ctx.translate(rect.left + rect.width / 2, rect.top + rect.height / 2);
  ctx.rotate((rect.angle * Math.PI) / 180);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-rect.width / 2, -rect.height / 2);
}

function shadowColor(shadow: ReturnType<typeof shadowPaint>) {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const ctx = probe.getContext("2d")!;
  ctx.fillStyle = shadow.floodColor ?? "black";
  ctx.globalAlpha = shadow.floodOpacity;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${g},${b},${a / 255})`;
}

/** Native source-over, destination-in and drop-shadow composition. Loading an
 * authored image (including SVG artwork assets) does not serialize a layer or
 * require an SVG element to be constructed. */
export async function prepareImageScene(
  scene: NativeImageScene,
  loadImage: ImageLoader = defaultLoadImage,
): Promise<LayerPaint> {
  const unique = new Map<string, Promise<HTMLImageElement>>();
  const load = (url: string) => {
    if (!unique.has(url)) unique.set(url, loadImage(url));
    return unique.get(url)!;
  };
  const [items, mask] = await Promise.all([
    Promise.all(scene.items.map(async (item) => ({ ...item, image: await load(item.url) }))),
    scene.mask?.url ? load(scene.mask.url) : undefined,
  ]);
  const color = scene.shadow ? shadowColor(scene.shadow) : undefined;
  const content: Paint = (ctx) => {
    ctx.save();
    if (scene.contentRect) place(ctx, scene.contentRect);
    for (const { image, x, y, width, height, clip } of items) {
      ctx.save();
      if (clip) {
        ctx.beginPath();
        ctx.rect(0, 0, clip.width, clip.height);
        ctx.clip();
      }
      const h = height ?? (width * image.naturalHeight) / image.naturalWidth;
      if (width > 0 && h > 0) ctx.drawImage(image, x, y, width, h);
      ctx.restore();
    }
    ctx.restore();
    if (scene.border) {
      ctx.save();
      ctx.strokeStyle = "#222";
      ctx.lineWidth = 1;
      ctx.setLineDash([4]);
      ctx.strokeRect(0, 0, scene.border.width, scene.border.height);
      ctx.restore();
    }
  };
  const unmasked: Paint = (ctx) => {
    ctx.save();
    place(ctx, scene.rect, scene.scaleX, scene.scaleY);
    content(ctx);
    ctx.restore();
  };
  const maskContent: Paint = (ctx) => {
    const m = scene.mask!;
    ctx.save();
    place(ctx, scene.rect, scene.scaleX, scene.scaleY);
    if (mask) ctx.drawImage(mask, 0, 0, m.width, m.height);
    else {
      const padding = m.padded ? 0.5 : 0;
      ctx.fillStyle = "white";
      ctx.fillRect(-padding, -padding, m.width + 2 * padding, m.height + 2 * padding);
    }
    ctx.restore();
  };
  const draw: Paint = (ctx) => {
    ctx.save();
    try {
      if (
        !scene.mask &&
        !scene.shadow &&
        (scene.opacity === 1 || (items.length === 1 && !scene.border))
      ) {
        ctx.globalAlpha *= scene.opacity;
        unmasked(ctx);
        return;
      }
      withScratch(ctx, (buffer, scratch) => {
        unmasked(scratch);
        if (scene.mask) {
          withScratch(scratch, (maskBuffer, maskCtx) => {
            maskContent(maskCtx);
            scratch.save();
            scratch.resetTransform();
            scratch.globalCompositeOperation = "destination-in";
            scratch.drawImage(maskBuffer, 0, 0);
            scratch.restore();
          });
        }
        const world = ctx.getTransform();
        ctx.resetTransform();
        ctx.globalAlpha *= scene.opacity;
        if (scene.shadow) {
          ctx.shadowColor = color!;
          ctx.shadowBlur = Math.max(
            0,
            scene.shadow.stdDeviation *
              2 *
              Math.sqrt(Math.abs(world.a * world.d - world.b * world.c)),
          );
          ctx.shadowOffsetX = world.a * scene.shadow.dx + world.c * scene.shadow.dy;
          ctx.shadowOffsetY = world.b * scene.shadow.dx + world.d * scene.shadow.dy;
        }
        ctx.drawImage(buffer, 0, 0);
      });
    } finally {
      ctx.restore();
    }
  };
  return { draw, animated: false };
}

const empty = (): LayerPaint => ({ draw: () => {}, animated: false });
export async function prepareNativeImagePaint(
  layer: IArtworkLayer,
  options: NativeImageOptions = {},
): Promise<LayerPaint> {
  const scene = describeNativeImage(layer, options);
  return scene ? prepareImageScene(scene, options.loadImage) : empty();
}

export function prepareNativeColorPaint(
  layer: IArtworkLayer,
  options: Pick<NativeImageOptions, "mode" | "cachedRect" | "zoom"> = {},
): LayerPaint {
  const rect =
    options.mode === "editor"
      ? editorRect(layer, options.cachedRect ?? null, options.zoom ?? 1)
      : { ...layer.tools };
  const fill = layer.tools.fill || "transparent";
  return {
    animated: false,
    draw(ctx) {
      ctx.save();
      place(ctx, rect);
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.restore();
    },
  };
}

export async function prepareNativeRepositionPaint(
  reposition: IEditorClipartReposition,
  cachedRect: BoundingRect | null,
  zoom = 1,
  loadImage: ImageLoader = defaultLoadImage,
): Promise<LayerPaint> {
  if (!cachedRect || !reposition.clipartUrl) return empty();
  const width = cachedRect.width * zoom;
  const height = cachedRect.height * zoom;
  const rect = {
    width,
    height,
    left: cachedRect.left * zoom - (cachedRect.originX === "center" ? width / 2 : 0),
    top: cachedRect.top * zoom - (cachedRect.originY === "center" ? height / 2 : 0),
    angle: cachedRect.angle,
  };
  return prepareImageScene(
    {
      rect,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      items: [{ url: reposition.clipartUrl, x: 0, y: 0, width, height }],
    },
    loadImage,
  );
}
