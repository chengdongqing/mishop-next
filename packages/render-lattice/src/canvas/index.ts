export {
  CanvasRenderer,
  createCanvasRenderer,
  type CanvasRendererOptions,
  type PreparedLayer,
} from "./renderer.js";
export { imagePlacement, paintImage, paintMasked, type ImagePlacement } from "./image.js";
export { paintShape, shapePath } from "./shape.js";
export { drawCanvasControls, type CanvasControlStyle } from "./interaction.js";
export type { CanvasPaintEnvironment } from "./environment.js";
export {
  drawPerspective,
  disposePerspectiveResources,
  type PerspectiveOptions,
} from "./perspective.js";
export { createMaterialPainter, disposeMaterialResources, type MaterialScene } from "./material.js";
export {
  CompositePainter,
  compositeSourceSize,
  type CompositeLayer,
  type CompositeOverlay,
  type CompositeOptions,
  type CompositeContext,
} from "./composite.js";
export { layoutText, layoutCurve, curveGeometry, textInkBounds, type TextLayout } from "./text.js";
export type { CurveLayout } from "./text/curve.js";

export { curveInkBounds } from "./text/curve.js";
export {
  measureContext,
  ink,
  graphemes,
  fontString,
  style as styleTextContext,
  type Ink,
} from "./text/metrics.js";
export { wrapMeasuredText } from "./text/wrap.js";

export * from "./raster-cache.js";
export * from "./viewport-raster.js";
export * from "./retained-frame.js";
export * from "./retained-scene.js";
