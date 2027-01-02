import type { PbrSurface } from "material-lattice";
import type { Point, Size, Position, OriginX, OriginY } from "./types.js";
import type { AffineMatrix } from "./affine.js";
import type { NativeMockupPerspective } from "./perspective.js";

/** All geometry is in logical scene pixels. Rotation is clockwise degrees about a layer's center. */
export interface Lighting {
  angle: number;
  elevation: number;
  intensity?: number;
  color?: string;
}
export interface Shadow {
  color: string;
  /** Canvas shadow blur pixels; SVG standard deviation is blur / 2. */
  blur: number;
  offsetX?: number;
  offsetY?: number;
  opacity?: number;
  distance?: number;
  angle?: number;
}
export interface TextRun {
  text: string;
  fill?: string;
  fontWeight?: number | string;
}
/** Angular fields are degrees; default direction is clockwise in screen coordinates. */
export interface TextCurve {
  radius: number;
  center?: Point;
  /** Explicit arc offset in logical units. Omit for alignment within the arc. */
  offset?: number;
  startAngle?: number;
  sweep?: number;
  direction?: "clockwise" | "counterclockwise";
}
export interface Neon {
  color: string;
  glow?: number;
  width?: number;
  intensity?: number;
  mode?: "static" | "pulse" | "flow" | "flicker" | "rgb";
  speed?: number;
  /** Author-provided RGB stops and deterministic timing in milliseconds. */
  palette?: readonly string[];
  colorPeriod?: number;
  pulsePeriod?: number;
  pulseValues?: readonly number[];
  pulseTarget?: "glow" | "all";
  glows?: readonly { radius: number; opacity: number }[];
  flowTarget?: "stroke" | "fill";
  flowPeriod?: number;
  flowPadding?: number;
  flowReference?: "box" | "ink";
  flowCycles?: number;
  strokeColor?: string;
  fillColor?: string;
  filterClip?: "ink-double" | "none";
}
/** Material controls use 0–100 percentages, including depth, roughness, intensity and texture. */
export interface Material {
  type: "gold" | "silver" | "emboss" | "deboss" | "engrave" | "brushed" | "titanium" | "holographic" | "custom";
  color?: string;
  depth?: number;
  roughness?: number;
  intensity?: number;
  texture?: number;
  metallic?: number;
  iridescence?: number;
  surface?: PbrSurface;
  lighting?: Lighting;
}
export type ShapeKind =
  | "rect"
  | "ellipse"
  | "circle"
  | "triangle"
  | "star"
  | "heart"
  | "line"
  | "polygon"
  | "path";
export interface Mask {
  shape?: ShapeKind;
  path?: string;
  assetId?: string;
  rect?: Position;
  invert?: boolean;
}
export interface BaseLayer extends Size {
  id: string;
  name?: string;
  x: number;
  y: number;
  rotation?: number;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
  scaleX?: number;
  scaleY?: number;
  /** Local pivot in logical pixels (default: layer center). */
  pivot?: Point;
  /** Optional skew in clockwise degrees, applied before rotation. */
  skewX?: number;
  skewY?: number;
  /** Exact local affine transform, replacing the derived pivot/rotate/skew/scale.
   * Parent translation x/y remains outside this matrix. */
  affine?: AffineMatrix;
  shadow?: Shadow;
  perspective?: NativeMockupPerspective;
}
export interface TextLayer extends BaseLayer {
  type: "text";
  text: string;
  fontFamily?: string;
  /** Optional font file resolved by the caller-provided asset provider. */
  fontAssetId?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontStyle?: "normal" | "italic";
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  align?: OriginX;
  verticalAlign?: OriginY;
  /** Explicit local run anchor/baseline; bypasses box fitting for authored single-line text. */
  placement?: { x: number; baseline: number | "font-center"; anchor?: OriginX };
  /** Exact glyph-local affine, before the layer affine/perspective. */
  inkTransform?: AffineMatrix;
  /** Explicit lines retain application-supplied breaks; no automatic reflow. */
  manualWrap?: boolean;
  /** Optional padding for paragraph fitting, in logical scene pixels. */
  paragraphInset?: number;
  /** Preserve the authored line anchors instead of recentering every line by measured ink. */
  paragraphAnchor?: "advance" | "ink";
  /** Vertical paragraph padding, independent of horizontal inset. */
  paragraphVerticalInset?: number;
  /** Optional authored transform used only to test paragraph fit before paint. */
  paragraphFitTransform?: AffineMatrix;
  /** The fitting constraint may differ from the line anchor/wrapping inset. */
  paragraphFitInset?: number;
  /** Optional capped font-relative horizontal inset as font size decreases. */
  paragraphInsetPolicy?: { minimum: number; fontRatio: number; extra?: number };
  lineHeight?: number;
  letterSpacing?: number;
  direction?: "ltr" | "rtl";
  wrap?: boolean;
  autoFit?: boolean;
  curve?: TextCurve;
  runs?: TextRun[];
  neon?: Neon;
  material?: Material;
  texture?: { assetId: string; fit?: "cover" | "contain" | "stretch"; rect?: Position };
}
export interface ImageLayer extends BaseLayer {
  material?: Material;
  type: "image";
  assetId: string;
  fit?: "cover" | "contain" | "stretch";
  crop?: Position;
  mask?: Mask;
}
export interface ShapeLayer extends BaseLayer {
  material?: Material;
  type: "shape";
  shape: ShapeKind;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeDash?: number[];
  path?: string;
  radius?: number;
  sides?: number;
  points?: Point[];
  gradient?: { from: Point; to: Point; stops: { offset: number; color: string }[] };
}
export interface GroupLayer extends BaseLayer {
  type: "group";
  layers: Layer[];
  mask?: Mask;
}
export type Layer = TextLayer | ImageLayer | ShapeLayer | GroupLayer;
export interface SceneDocument extends Size {
  version?: 1;
  id?: string;
  background?: string;
  layers: Layer[];
  lighting?: Lighting;
}
export interface AssetSource {
  url: string;
  mime?: string;
  width?: number;
  height?: number;
}
/** Asset IDs remain stable; apps inject a provider, not private URLs into the renderer. */
export interface AssetProvider {
  resolve(id: string): Promise<AssetSource>;
}
export function createAssetProvider(
  assets: Readonly<Record<string, string | AssetSource>>,
): AssetProvider {
  return {
    async resolve(id) {
      const source = assets[id];
      if (!source) throw Error(`Unknown asset: ${id}`);
      return typeof source === "string" ? { url: source } : source;
    },
  };
}
export function walkLayers(layers: readonly Layer[], visit: (layer: Layer) => void): void {
  for (const layer of layers) {
    visit(layer);
    if (layer.type === "group") walkLayers(layer.layers, visit);
  }
}
export function findLayer(scene: SceneDocument, id: string): Layer | undefined {
  let found: Layer | undefined;
  walkLayers(scene.layers, (layer) => {
    if (layer.id === id && !found) found = layer;
  });
  return found;
}
export function validateScene(scene: SceneDocument): void {
  const positive = (v: number) => Number.isFinite(v) && v > 0;
  if (!positive(scene.width) || !positive(scene.height))
    throw Error("Scene dimensions must be positive and finite");
  const ids = new Set<string>();
  walkLayers(scene.layers, (layer) => {
    if (!layer.id || ids.has(layer.id)) throw Error(`Missing or duplicate layer ID: ${layer.id}`);
    ids.add(layer.id);
    if (
      !positive(layer.width) ||
      !positive(layer.height) ||
      !Number.isFinite(layer.x) ||
      !Number.isFinite(layer.y)
    )
      throw Error(`Invalid geometry for layer: ${layer.id}`);
  });
}
