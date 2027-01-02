import type { BoundingRect, OriginX, Point, Position, Size } from "../core/types.js";
import type { Layer, ShapeLayer } from "../core/scene.js";
import { layerToScene, sceneToLayer } from "../core/interaction.js";
import { mockupHomography, mockupProjectedBoundary, projectMockupPoint, projectSurfaceLocal, mockupBoundary, hasMockupBend, type CurveHandle, type NativeMockupPerspective } from "../core/perspective.js";
import { controlVisual, controlTokens as tokens } from "./visual.js";
import {
  rotatePoint,
  type SelectionControls,
  type SelectionHandle,
  type Corner,
} from "./geometry.js";
import { rotationIcon } from "./rotation.js";

/** Adapt an anchor-based editor bounds record to a regular scene layer.
 * Text alignment is a pivot, not a translation applied after rotation. */
export function controlLayerFromRect(rect: BoundingRect, textAlign?: OriginX): ShapeLayer {
  const x = textAlign
    ? textAlign === "center"
      ? rect.width / 2
      : textAlign === "right"
        ? rect.width
        : 0
    : rect.originX === "center"
      ? rect.width / 2
      : rect.originX === "right"
        ? rect.width
        : 0;
  const y =
    textAlign || rect.originY === "center"
      ? rect.height / 2
      : rect.originY === "bottom"
        ? rect.height
        : 0;
  return {
    type: "shape",
    id: "control",
    shape: "rect",
    x: rect.left - x,
    y: rect.top - y,
    width: rect.width,
    height: rect.height,
    rotation: rect.angle,
    pivot: { x: textAlign ? x : rect.width / 2, y: rect.height / 2 },
    scaleX: rect.scaleX,
    scaleY: rect.scaleY,
  };
}
const cornerNames: readonly Corner[] = ["ne", "se", "sw", "nw"];
export const controlResizeDirections = cornerNames;
export function controlCursor(handle: SelectionHandle | "n" | "s" | "e" | "w" | null): string {
  if (handle === "rotate") return "ew-resize";
  if (handle === "move") return "pointer";
  if (handle === "ne" || handle === "sw") return "nesw-resize";
  if (handle === "nw" || handle === "se") return "nwse-resize";
  if (handle === "n" || handle === "s") return "ns-resize";
  if (handle === "e" || handle === "w") return "ew-resize";
  return "";
}
/** Selection chrome is planar even while a layer's contents have a
 * perspective warp; perspective has its own corner controls. */
export function rectControlGeometry(layer: Layer, zoom = 1): SelectionControls {
  const planar = { ...layer, perspective: undefined };
  const at = (p: Point) => layerToScene(p, planar);
  const center = at({ x: layer.width / 2, y: layer.height / 2 });
  const topLeft = at({ x: 0, y: 0 }),
    topRight = at({ x: layer.width, y: 0 }),
    bottomRight = at({ x: layer.width, y: layer.height });
  const width = Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y);
  const height = Math.hypot(bottomRight.x - topRight.x, bottomRight.y - topRight.y);
  const rotation = (Math.atan2(topRight.y - topLeft.y, topRight.x - topLeft.x) * 180) / Math.PI;
  const world = (x: number, y: number) => {
    const p = rotatePoint({ x, y }, rotation);
    return { x: center.x + p.x, y: center.y + p.y };
  };
  return {
    center,
    width,
    height,
    rotation,
    ids: [layer.id],
    corners: {
      nw: world(-width / 2, -height / 2),
      ne: world(width / 2, -height / 2),
      se: world(width / 2, height / 2),
      sw: world(-width / 2, height / 2),
    },
    rotate: world(0, -height / 2 - tokens.offset / Math.max(0.001, zoom)),
  };
}
export interface RectControlOptions {
  resizeable?: boolean;
  rotatable?: boolean;
  showSize?: boolean;
  showDegrees?: boolean;
  showLabels?: boolean;
  label?: string;
  color?: string;
  borderColor?: string;
  handleFill?: string;
  fontFamily?: string;
}
export function hitRectControl(
  box: SelectionControls | null,
  point: Point,
  zoom = 1,
  options: RectControlOptions = {},
): SelectionHandle | null {
  if (!box) return null;
  let closest: SelectionHandle | null = null,
    distance = Infinity;
  const consider = (name: SelectionHandle, p: Point, r: number) => {
    const d = Math.hypot(p.x - point.x, p.y - point.y) * zoom;
    if (d <= r && d < distance) {
      closest = name;
      distance = d;
    }
  };
  if (options.rotatable !== false)
    consider("rotate", box.rotate, tokens.rotation + tokens.hitPadding);
  if (options.resizeable !== false)
    for (const name of cornerNames)
      consider(name, box.corners[name], tokens.corner + tokens.hitPadding);
  if (closest) return closest;
  const local = rotatePoint(
    { x: point.x - box.center.x, y: point.y - box.center.y },
    -box.rotation,
  );
  return Math.abs(local.x) <= box.width / 2 && Math.abs(local.y) <= box.height / 2 ? "move" : null;
}
function themeFor(ctx: CanvasRenderingContext2D) {
  const css = getComputedStyle(ctx.canvas);
  return {
    css,
    token: (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback,
  };
}
export function strokeControlPolygon(ctx: CanvasRenderingContext2D, points: readonly Point[]) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}
/** One native selection painter, with optional capabilities and semantic host theme tokens. */
export function drawRectControl(
  ctx: CanvasRenderingContext2D,
  box: SelectionControls | null,
  zoom = 1,
  options: RectControlOptions = {},
) {
  if (!box || !(zoom > 0)) return;
  const { w, h, labels, knobs, axes, stem } = controlVisual(box, zoom);
  const { css, token } = themeFor(ctx);
  const color = options.color ?? token("--editor-selection", "#00c4cc"),
    stroke = options.borderColor ?? color;
  const fill = options.handleFill ?? token("--editor-handle-surface", "#fff");
  ctx.save();
  try {
    ctx.translate(box.center.x, box.center.y);
    ctx.rotate((box.rotation * Math.PI) / 180);
    ctx.scale(1 / zoom, 1 / zoom);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = tokens.border;
    ctx.strokeRect(
      -w + tokens.border / 2,
      -h + tokens.border / 2,
      Math.max(0, w * 2 - tokens.border),
      Math.max(0, h * 2 - tokens.border),
    );
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([tokens.dash, tokens.dash]);
    ctx.stroke(new Path2D(axes));
    ctx.setLineDash([]);
    if (options.rotatable !== false) {
      ctx.fillStyle = stroke;
      ctx.fillRect(stem.x, stem.y, stem.width, stem.height);
    }
    const dpr = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
    for (const { name, x, y, r } of knobs) {
      if (name === "rotate" ? options.rotatable === false : options.resizeable === false) continue;
      ctx.save();
      ctx.shadowColor = tokens.shadow;
      ctx.shadowBlur = tokens.blur * dpr;
      ctx.shadowOffsetY = tokens.drop * dpr;
      const disk = (radius: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      };
      disk(r, fill);
      ctx.shadowColor = "transparent";
      if (name === "rotate") {
        ctx.translate(x - tokens.icon / 2, y - tokens.icon / 2);
        ctx.scale(tokens.icon / 24, tokens.icon / 24);
        ctx.fillStyle = "#000";
        ctx.fill(new Path2D(rotationIcon));
      }
      ctx.restore();
    }
    if (options.showLabels !== false) {
      for (const label of labels) {
        if (label.kind === "size" && options.showSize === false) continue;
        if (
          label.kind === "angle" &&
          (options.showDegrees === false || options.rotatable === false)
        )
          continue;
        // The standalone theme is a pill; apps may supply their own corner radius.
        const radius = Math.max(
          0,
          parseFloat(token("--editor-label-radius", String(label.height / 2))) || 0,
        );
        ctx.fillStyle = token(
          label.bg,
          label.kind === "size" && css.getPropertyValue("--editor-selection-text").trim()
            ? color
            : label.background,
        );
        ctx.beginPath();
        ctx.roundRect(
          label.x - label.width / 2,
          label.y - label.height / 2,
          label.width,
          label.height,
          Math.min(radius, label.height / 2),
        );
        ctx.fill();
        ctx.font = options.fontFamily ? "400 12px " + options.fontFamily : tokens.font;
        ctx.fillStyle = token(
          label.ink,
          label.kind === "size" ? token("--editor-selection-text", label.color) : label.color,
        );
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(label.text, label.x, label.y + 4);
      }
    }
    if (options.label) {
      ctx.fillStyle = color;
      ctx.font = "bold 18px " + (options.fontFamily ?? css.fontFamily ?? "sans-serif");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(options.label, 0, 0, Math.max(1, w * 1.8));
    }
  } finally {
    ctx.restore();
  }
}
export function rectCorners(rect: Position): Point[] {
  return [
    { x: rect.left + rect.width, y: rect.top },
    { x: rect.left + rect.width, y: rect.top + rect.height },
    { x: rect.left, y: rect.top + rect.height },
    { x: rect.left, y: rect.top },
  ];
}
export function drawLayerHover(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  zoom = 1,
  color?: string,
) {
  if (!(zoom > 0)) return;
  const { token } = themeFor(ctx);
  ctx.save();
  try {
    strokeControlPolygon(
      ctx,
      rectCorners({ left: 0, top: 0, width: layer.width, height: layer.height }).map((p) =>
        layerToScene(p, layer),
      ),
    );
    ctx.lineWidth = tokens.border / zoom;
    ctx.strokeStyle = color ?? token("--editor-selection", "#00c4cc");
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}
export { resizeRectByDelta, type ResizeRectOptions, type ResizeDirection } from "./geometry.js";
export function rotateFromPointer(
  angle: number,
  start: Point,
  center: Point,
  current: Point,
  snapAngle?: number,
): number {
  const before = Math.atan2(start.y - center.y, start.x - center.x),
    after = Math.atan2(current.y - center.y, current.x - center.x);
  const value = Math.round(angle + ((after - before) * 180) / Math.PI);
  return snapAngle ? Math.round(value / snapAngle) * snapAngle : value;
}
export function moveRectByDelta<T extends { left: number; top: number }>(rect: T, delta: Point): T {
  return { ...rect, left: Math.round(rect.left + delta.x), top: Math.round(rect.top + delta.y) };
}
export type ProjectionCorner = "tl" | "tr" | "bl" | "br";
export const projectionDirections: readonly ProjectionCorner[] = ["tr", "br", "bl", "tl"];
export type ProjectionMode = "mask" | "perspective";
export interface ProjectionControlPoint {
  direction: ProjectionCorner;
  local: Point;
  point: Point;
}
export function projectionControlPoints(
  layer: Layer,
  mode: ProjectionMode,
  mask?: Position,
): ProjectionControlPoint[] {
  if (mode === "mask" && !mask) return [];
  if (mode === "perspective" && !layer.perspective) return [];
  const points =
    mode === "mask"
      ? rectCorners(mask!)
      : projectionDirections.map((key) => layer.perspective![key]);
  const target = mode === "mask" ? layer : { ...layer, perspective: undefined };
  return projectionDirections.map((direction, i) => ({
    direction,
    local: points[i]!,
    point: layerToScene(points[i]!, target),
  }));
}
/** Two independent, visible mid-edge controls: local coordinates already
 * include the planar projective transform; scene coordinates add placement. */
export function curveControlPoints(layer:Layer) {
  if(!layer.perspective?.curvature) return [];
  const p=layer.perspective,m=mockupHomography(layer.width,layer.height,p);
  const target={...layer,perspective:undefined};
  return (["bendTop","bendBottom"] as const).map((handle:CurveHandle)=>{
    const local=projectMockupPoint(m,projectSurfaceLocal({x:layer.width/2,y:handle==="bendTop"?0:layer.height},layer.width,layer.height,p));
    return {handle,local,point:layerToScene(local,target)};
  });
}
export function curveControlOutline(layer:Layer) {
  if(!layer.perspective?.curvature) return [];
  const target={...layer,perspective:undefined};
  return mockupProjectedBoundary(layer.width,layer.height,layer.perspective).map(local=>({local,point:layerToScene(local,target)}));
}
export function hitCurveControl(layer:Layer,point:Point,zoom=1):CurveHandle|undefined {
  return curveControlPoints(layer).find(p=>Math.hypot(p.point.x-point.x,p.point.y-point.y)*zoom<=tokens.corner+6)?.handle;
}
export function drawCurveControls(ctx:CanvasRenderingContext2D,layer:Layer,zoom=1) {
  const points=curveControlPoints(layer);
  if(!points.length)return;
  const outline=curveControlOutline(layer).map(p=>p.point);
  ctx.save();
  try {
    ctx.strokeStyle="#d96f31";ctx.lineWidth=1.5/zoom;
    strokeControlPolygon(ctx,outline);ctx.stroke();
    for(const {point} of points){
      ctx.save();
      ctx.shadowColor=tokens.shadow;
      const dpr=Math.hypot(ctx.getTransform().a,ctx.getTransform().b)/zoom;
      ctx.shadowBlur=tokens.blur*dpr;ctx.shadowOffsetY=tokens.drop*dpr;
      ctx.beginPath();ctx.arc(point.x,point.y,tokens.corner/zoom,0,Math.PI*2);
      ctx.fillStyle="#ed854c";ctx.fill();
      ctx.restore();
    }
  }finally{ctx.restore()}
}
export function hitProjectionControl(
  layer: Layer,
  mode: ProjectionMode,
  point: Point,
  zoom = 1,
  mask?: Position,
): ProjectionCorner | "move" | null {
  let nearest: ProjectionCorner | null = null,
    distance = Infinity;
  for (const p of projectionControlPoints(layer, mode, mask)) {
    const d = Math.hypot(p.point.x - point.x, p.point.y - point.y) * zoom;
    if (d <= tokens.corner + 4 && d < distance) {
      nearest = p.direction;
      distance = d;
    }
  }
  if (nearest) return nearest;
  if (mode === "mask" && mask) {
    const p = sceneToLayer(point, layer);
    if (
      p.x >= mask.left &&
      p.x <= mask.left + mask.width &&
      p.y >= mask.top &&
      p.y <= mask.top + mask.height
    )
      return "move";
  }
  return null;
}
export function drawProjectionControls(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  mode: ProjectionMode,
  zoom = 1,
  mask?: Position,
  highlight=false,
) {
  if (!(zoom > 0)) return;
  const { token } = themeFor(ctx),
    color = token("--editor-selection", "#00c4cc"),
    fill = token("--editor-handle-surface", "#fff");
  const points = projectionControlPoints(layer, mode, mask);
  const target = mode === "mask" ? layer : { ...layer, perspective: undefined };
  ctx.save();
  try {
    if (mode === "mask" && mask) {
      strokeControlPolygon(
        ctx,
        mockupBoundary(layer.width,layer.height,layer.perspective&&hasMockupBend(layer.perspective)?32:1).map(p=>layerToScene(p,target)),
      );
      ctx.lineWidth = 1 / zoom;
      ctx.strokeStyle = color;
      ctx.stroke();
      strokeControlPolygon(
        ctx,
        layer.perspective&&hasMockupBend(layer.perspective)
          ?mockupBoundary(mask.width,mask.height,32).map(p=>layerToScene({x:p.x+mask.left,y:p.y+mask.top},target))
          :points.map(p=>p.point),
      );
      if(highlight){ctx.fillStyle="rgba(76,194,73,.34)";ctx.fill()}
      ctx.lineWidth = 2 / zoom;
      ctx.strokeStyle = "#4cc249";
      ctx.stroke();
    }
    // Curved outline is painted before this call; ordinary perspective needs
    // the same continuous outline connecting the four projected handles.
    if(mode==="perspective"&&!layer.perspective?.curvature){
      strokeControlPolygon(ctx,points.map(p=>p.point));
      ctx.strokeStyle="#d96f31";ctx.lineWidth=1.5/zoom;ctx.stroke();
    }
    const dpr = Math.hypot(ctx.getTransform().a, ctx.getTransform().b) / zoom;
    for (const { local: p } of points) {
      const outline = Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        return layerToScene(
          {
            x: p.x + (Math.cos(a) * tokens.corner) / zoom,
            y: p.y + (Math.sin(a) * tokens.corner) / zoom,
          },
          target,
        );
      });
      ctx.save();
      ctx.shadowColor = tokens.shadow;
      ctx.shadowBlur = tokens.blur * dpr;
      ctx.shadowOffsetY = tokens.drop * dpr;
      ctx.fillStyle = fill;
      strokeControlPolygon(ctx, outline);
      ctx.fill();
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}
export function projectionCursor(mode: ProjectionMode, target: ProjectionCorner | "move"): string {
  if (target === "move") return "move";
  if (mode === "perspective") return "grab";
  return target === "tr" || target === "bl" ? "nesw-resize" : "nwse-resize";
}
/** A rejected corner keeps the last valid quad; the host retains gesture state. */
export function updatePerspectiveCorner(
  initial: NativeMockupPerspective,
  size: Size,
  corner: ProjectionCorner,
  delta: Point,
): NativeMockupPerspective | undefined {
  const point = initial[corner],
    next = { ...initial, [corner]: { x: point.x + delta.x, y: point.y + delta.y } };
  try {
    mockupProjectedBoundary(size.width, size.height, next);
    return next;
  } catch {
    return undefined;
  }
}

/** A CSS transform with a nonzero transform-origin acts on centered
 * coordinates. Conjugate the exact shared top-left homography, not a second
 * independently fitted projective matrix. */
export function perspectiveCssForOrigin(
  width: number,
  height: number,
  perspective: NativeMockupPerspective,
  origin: Point = { x: width / 2, y: height / 2 },
) {
  const [a, b, c, d, e, f, g, h, i] = mockupHomography(width, height, perspective);
  const x = origin.x,
    y = origin.y,
    w = g * x + h * y + i;
  const matrix = [
    a - x * g,
    d - y * g,
    0,
    g,
    b - x * h,
    e - y * h,
    0,
    h,
    0,
    0,
    1,
    0,
    a * x + b * y + c - x * w,
    d * x + e * y + f - y * w,
    0,
    w,
  ];
  return `matrix3d(${matrix.join(",")})`;
}
