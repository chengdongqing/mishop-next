/** Pixel-coordinate product presentation. This is a mockup, never a print area
 * or production raster; approved base image dimensions are supplied by the
 * server publication path. Layers are ordered from back to front. */
export type NativeMockupRect = { left: number; top: number; width: number; height: number };
import { mockupProjectedBoundary, type NativeMockupPerspective } from "render-lattice/core";
import { validMockupSample, type MockupSampleRegion } from "./mockup-sample";
export type NativeMockupGeometry = NativeMockupRect & {
  id: number;
  angle: number;
  opacity: number;
  title?: string;
  visible?: boolean;
  originX: "left" | "center" | "right";
  originY: "top" | "center" | "bottom";
  mask?: NativeMockupRect;
  sampleRegion?: MockupSampleRegion;
  perspective?: NativeMockupPerspective;
};
export type NativeMockupPrintLayer = NativeMockupGeometry & {
  type?: "print";
  artworkId: number;
  imageUrl?: never;
  imageWidth?: never;
  imageHeight?: never;
};
export type NativeMockupImageLayer = NativeMockupGeometry & {
  type: "image";
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  artworkId?: never;
};
export type NativeMockupLayer = NativeMockupPrintLayer | NativeMockupImageLayer;
export type NativeMockupComposition = {
  id: number;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  skuIds: number[];
  backgroundColor?: string;
  layers: NativeMockupLayer[];
};
export type NativeMockupApproval = {
  artworkIds: ReadonlySet<number>;
  skuIds: ReadonlySet<number>;
  imageUrls: ReadonlySet<string>;
};
function object(raw: unknown, keys: string[]) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Invalid mockup object");
  const value = raw as Record<string, unknown>;
  if (Object.keys(value).some((key) => !keys.includes(key)))
    throw Error("Unknown or unsupported mockup property");
  return value;
}
function id(raw: unknown) {
  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw <= 0)
    throw Error("Invalid mockup ID");
  return raw;
}
function finite(raw: unknown, min: number, max: number) {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < min || raw > max)
    throw Error("Invalid mockup geometry");
  return raw;
}
function rect(value: Record<string, unknown>, limit: number): NativeMockupRect {
  return {
    left: finite(value.left, -limit, limit),
    top: finite(value.top, -limit, limit),
    width: finite(value.width, 0.01, limit),
    height: finite(value.height, 0.01, limit),
  };
}
function uniqueIds(raw: unknown, allowed: ReadonlySet<number>, max: number) {
  if (!Array.isArray(raw) || raw.length > max) throw Error("Invalid mockup SKU scope");
  const ids = raw.map(id);
  if (new Set(ids).size !== ids.length || ids.some((i) => !allowed.has(i)))
    throw Error("Unknown or duplicate mockup SKU");
  return ids;
}
/** Do not allow remote, data, blob, scheme-relative, traversal or ambiguous URLs.
 * An exact server-approved root-relative image URL is additionally mandatory. */
export function isNativeMockupImageUrl(raw: unknown): raw is string {
  return (
    typeof raw === "string" &&
    raw.length <= 1024 &&
    /^\/[A-Za-z0-9._/-]+$/.test(raw) &&
    !raw.startsWith("//") &&
    raw
      .split("/")
      .slice(1)
      .every((part) => part !== "" && part !== "." && part !== "..")
  );
}
export function validateNativeMockups(
  raw: unknown,
  approval: NativeMockupApproval,
): NativeMockupComposition[] {
  if (!Array.isArray(raw) || raw.length > 30) throw Error("Invalid mockup list");
  const seen = new Set<number>();
  return raw.map((item) => {
    const c = object(item, [
      "id",
      "name",
      "imageUrl",
      "width",
      "height",
      "skuIds",
      "layers",
      "backgroundColor",
    ]);
    const key = id(c.id);
    if (seen.has(key)) throw Error("Duplicate mockup ID");
    seen.add(key);
    if (typeof c.name !== "string" || !c.name.trim() || c.name.length > 120)
      throw Error("Invalid mockup name");
    if (!isNativeMockupImageUrl(c.imageUrl) || !approval.imageUrls.has(c.imageUrl))
      throw Error("Unapproved mockup image");
    const width = finite(c.width, 1, 12000),
      height = finite(c.height, 1, 12000);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width * height > 40_000_000)
      throw Error("Invalid mockup pixel dimensions");
    if (!Array.isArray(c.layers) || !c.layers.length || c.layers.length > 100)
      throw Error("Invalid mockup layers");
    const layerIds = new Set<number>(),
      limit = Math.max(width, height) * 4;
    const layers = c.layers.map((rawLayer) => {
      const l = object(rawLayer, [
        "id",
        "artworkId",
        "type",
        "imageUrl",
        "imageWidth",
        "imageHeight",
        "perspective",
        "left",
        "top",
        "width",
        "height",
        "angle",
        "opacity",
        "title",
        "visible",
        "originX",
        "originY",
        "mask",
        "sampleRegion",
      ]);
      const layerId = id(l.id);
      if (layerIds.has(layerId)) throw Error("Duplicate mockup layer");
      layerIds.add(layerId);
      const originX = l.originX ?? "left",
        originY = l.originY ?? "top";
      if (originX !== "left" && originX !== "center" && originX !== "right")
        throw Error("Invalid horizontal origin");
      if (originY !== "top" && originY !== "center" && originY !== "bottom")
        throw Error("Invalid vertical origin");
      const geometry = rect(l, limit);
      let mask: NativeMockupRect | undefined;
      if (l.mask !== undefined) {
        mask = rect(object(l.mask, ["left", "top", "width", "height"]), limit);
        // Masks are local to printable placement. A nonintersecting mask is a
        // broken composition, not an invisible garment preview.
        if (
          mask.left >= geometry.width ||
          mask.top >= geometry.height ||
          mask.left + mask.width <= 0 ||
          mask.top + mask.height <= 0
        )
          throw Error("Mockup mask misses artwork");
      }
      const common: NativeMockupGeometry = {
        ...geometry,
        id: layerId,
        angle: finite(l.angle ?? 0, -360, 360),
        opacity: finite(l.opacity ?? 1, 0, 1),
        originX,
        originY,
      };
      if (l.title !== undefined) {
        if (typeof l.title !== "string" || !l.title.trim() || l.title.length > 120)
          throw Error("Invalid mockup layer title");
        common.title = l.title;
      }
      if (l.visible !== undefined) {
        if (typeof l.visible !== "boolean") throw Error("Invalid mockup layer visibility");
        common.visible = l.visible;
      }
      if (mask) common.mask = mask;
      if (l.sampleRegion !== undefined) {
        if (l.type === "image" || !validMockupSample(l.sampleRegion))
          throw Error("Invalid mockup artwork sample region");
        common.sampleRegion = l.sampleRegion;
      }
      if (l.perspective !== undefined) {
        const points = object(l.perspective, [
          "tl",
          "tr",
          "bl",
          "br",
          "curvature",
          "bendTop",
          "bendBottom",
        ]);
        const at = (key: string) => {
          const p = object(points[key], ["x", "y"]);
          return { x: finite(p.x, -limit, limit), y: finite(p.y, -limit, limit) };
        };
        common.perspective = { tl: at("tl"), tr: at("tr"), bl: at("bl"), br: at("br") };
        if (points.curvature !== undefined)
          common.perspective.curvature = finite(points.curvature, 0, 100);
        for (const key of ["bendTop", "bendBottom"] as const)
          if (points[key] !== undefined) common.perspective[key] = finite(points[key], -40, 40);
        mockupProjectedBoundary(geometry.width, geometry.height, common.perspective);
      }
      if (l.type === "image") {
        if (
          l.artworkId !== undefined ||
          !isNativeMockupImageUrl(l.imageUrl) ||
          !approval.imageUrls.has(l.imageUrl)
        )
          throw Error("Unapproved mockup overlay image");
        const imageWidth = finite(l.imageWidth, 1, 12000),
          imageHeight = finite(l.imageHeight, 1, 12000);
        if (
          !Number.isInteger(imageWidth) ||
          !Number.isInteger(imageHeight) ||
          imageWidth * imageHeight > 40_000_000
        )
          throw Error("Invalid overlay intrinsic dimensions");
        return {
          ...common,
          type: "image",
          imageUrl: l.imageUrl,
          imageWidth,
          imageHeight,
        } as NativeMockupImageLayer;
      }
      if (
        (l.type !== undefined && l.type !== "print") ||
        l.imageUrl !== undefined ||
        l.imageWidth !== undefined ||
        l.imageHeight !== undefined
      )
        throw Error("Unknown layer type");
      const artworkId = id(l.artworkId);
      if (!approval.artworkIds.has(artworkId)) throw Error("Unknown artwork");
      return (
        l.type === "print" ? { ...common, type: "print", artworkId } : { ...common, artworkId }
      ) as NativeMockupPrintLayer;
    });
    if (
      c.backgroundColor !== undefined &&
      (typeof c.backgroundColor !== "string" ||
        !/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(c.backgroundColor))
    )
      throw Error("Invalid mockup background color");
    if (!layers.some((layer) => layer.type !== "image"))
      throw Error("Mockup needs a native print layer");
    return {
      id: key,
      name: c.name,
      imageUrl: c.imageUrl,
      width,
      height,
      skuIds: uniqueIds(c.skuIds ?? [], approval.skuIds, 2000),
      ...(typeof c.backgroundColor === "string" ? { backgroundColor: c.backgroundColor } : {}),
      layers,
    };
  });
}
/** Original canvas export places artwork inside a rect, centered and without
 * stretching. Native SVG viewBox has the same meet behavior. Origins have been
 * normalized once here, and rotation is about rectangle center like the original. */
export function nativeMockupPlacement(layer: NativeMockupGeometry) {
  const left =
    layer.left -
    (layer.originX === "right" ? layer.width : layer.originX === "center" ? layer.width / 2 : 0);
  const top =
    layer.top -
    (layer.originY === "bottom" ? layer.height : layer.originY === "center" ? layer.height / 2 : 0);
  return {
    left,
    top,
    width: layer.width,
    height: layer.height,
    transform: `translate(${left} ${top}) rotate(${layer.angle} ${layer.width / 2} ${layer.height / 2})`,
  };
}
export function nativeMockupsForSku(
  compositions: readonly NativeMockupComposition[],
  skuId: number,
) {
  return compositions.filter((c) => c.skuIds.length === 0 || c.skuIds.includes(skuId));
}

/** Both base and uploaded overlays bind immutable intrinsic dimensions. */
export function nativeMockupImageReferences(compositions: readonly NativeMockupComposition[]) {
  return compositions.flatMap((c) => [
    { source: c.imageUrl, width: c.width, height: c.height },
    ...c.layers
      .filter((l): l is NativeMockupImageLayer => l.type === "image")
      .map((l) => ({ source: l.imageUrl, width: l.imageWidth, height: l.imageHeight })),
  ]);
}
