import { ImageLayerOption, ImageTextDirection } from "@pod/enums/layer";
import { ImageLayer } from "@pod/layers/image/ImageLayer";
import type { IArtworkLayer, MapOption } from "@pod/types/artwork";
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

export type Placement = { left: number; top: number; width: number; height: number; angle: number };
export type ImageItem = {
  url: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  clip?: { width: number; height: number };
};
export type AlphaMask = { width: number; height: number; url?: string; padded?: boolean };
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

export function editorRect(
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
