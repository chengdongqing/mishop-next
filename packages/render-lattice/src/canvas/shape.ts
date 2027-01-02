import type { Lighting, ShapeKind, ShapeLayer } from "../core/scene.js";
import { prepareTextureAtlas } from "material-lattice";
import { createMaterialPainter } from "./material.js";
import type { CanvasPaintEnvironment } from "./environment.js";
import { regularPolygonPoints } from "../core/shapes.js";
import type { Point } from "../core/types.js";

/** Coordinates are local logical pixels. Custom path data can be authored
 * independently of SVG DOM; Path2D interprets its geometry in Canvas. */
export function shapePath(
  shape: ShapeKind,
  width: number,
  height: number,
  options: { path?: string; radius?: number; points?: readonly Point[]; sides?: number } = {},
): Path2D {
  if (shape === "path") {
    if (!options.path) throw Error("Custom shape has no path");
    return new Path2D(options.path);
  }
  const p = new Path2D();
  if (options.points?.length) {
    const [first, ...rest] = options.points;
    p.moveTo(first!.x, first!.y);
    for (const point of rest) p.lineTo(point.x, point.y);
    p.closePath();
  } else if (shape === "line") {
    p.moveTo(0, height / 2);
    p.lineTo(width, height / 2);
  } else if (shape === "polygon") {
    regularPolygonPoints(width, height, options.sides).forEach(({ x, y }, i) =>
      i === 0 ? p.moveTo(x, y) : p.lineTo(x, y),
    );
    p.closePath();
  } else if (shape === "rect") {
    p.roundRect(
      0,
      0,
      width,
      height,
      Math.max(0, Math.min(options.radius ?? 0, width / 2, height / 2)),
    );
  } else if (shape === "ellipse" || shape === "circle") {
    const radius = Math.min(width, height) / 2;
    p.ellipse(
      width / 2,
      height / 2,
      shape === "circle" ? radius : width / 2,
      shape === "circle" ? radius : height / 2,
      0,
      0,
      Math.PI * 2,
    );
  } else if (shape === "triangle") {
    p.moveTo(width / 2, 0);
    p.lineTo(width, height);
    p.lineTo(0, height);
    p.closePath();
  } else if (shape === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        r = i % 2 ? 0.42 : 1;
      const x = width * (0.5 + (Math.cos(a) * r) / 2),
        y = height * (0.5 + (Math.sin(a) * r) / 2);
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    p.closePath();
  } else if (shape === "heart") {
    p.moveTo(width / 2, height);
    p.bezierCurveTo(width * 0.27, height * 0.75, 0, height * 0.48, 0, height * 0.26);
    p.bezierCurveTo(0, -height * 0.02, width * 0.31, -height * 0.09, width / 2, height * 0.22);
    p.bezierCurveTo(width * 0.69, -height * 0.09, width, -height * 0.02, width, height * 0.26);
    p.bezierCurveTo(width, height * 0.48, width * 0.73, height * 0.75, width / 2, height);
    p.closePath();
  } else {
    throw Error("Unsupported shape: " + String(shape));
  }
  return p;
}
export async function prepareShapePaint(layer: ShapeLayer, env: CanvasPaintEnvironment) {
  if (!layer.material) return (ctx: CanvasRenderingContext2D) => paintShape(ctx, layer);
  const atlas = await prepareTextureAtlas(
    layer.material.surface,
    env.image,
    document,
    Math.max(256, Math.min(1024, Math.max(layer.width, layer.height) * env.pixelRatio)),
  );
  const path = shapePath(layer.shape, layer.width, layer.height, layer);
  const draw = createMaterialPainter(
    (mask) => {
      mask.fillStyle = "#fff";
      mask.strokeStyle = "#fff";
      if (layer.shape === "line") {
        mask.lineWidth = layer.strokeWidth ?? 4;
        mask.lineCap = "round";
        mask.stroke(path);
      } else {
        mask.fill(path);
        if (layer.stroke && layer.stroke !== "none") {
          mask.strokeStyle = "#000";
          mask.lineWidth = layer.strokeWidth ?? 1;
          mask.stroke(path);
        }
      }
    },
    {
      effect: layer.material,
      light: env.request.scene.lighting,
      size: Math.max(12, Math.min(layer.width, layer.height)),
      force2D: env.force2D,
      renderer: env.materialRenderer,
      atlas,
    },
    layer.stroke ?? "#000",
    { x: 0, y: 0 },
    { left: -2, top: -2, right: layer.width + 2, bottom: layer.height + 2 },
  );
  return (ctx: CanvasRenderingContext2D) => {
    draw(ctx);
    if (env.materialRenderer.lastBackend) env.effects?.add(env.materialRenderer.lastBackend);
  };
}
export function paintShape(
  ctx: CanvasRenderingContext2D,
  layer: ShapeLayer,
  light?: Lighting,
): void {
  if (layer.material) {
    const path = shapePath(layer.shape, layer.width, layer.height, layer);
    createMaterialPainter(
      (mask) => {
        mask.fillStyle = "#fff";
        mask.strokeStyle = "#fff";
        if (layer.shape === "line") {
          mask.lineWidth = layer.strokeWidth ?? 4;
          mask.stroke(path);
        } else mask.fill(path);
      },
      { effect: layer.material, light, size: Math.max(12, Math.min(layer.width, layer.height)) },
      layer.stroke ?? "#000",
    )(ctx);
    return;
  }
  const path = shapePath(layer.shape, layer.width, layer.height, layer);
  if (layer.shape === "line") {
    const ink = layer.stroke ?? layer.fill ?? "#000";
    if (ink !== "none") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.1, layer.strokeWidth ?? 4);
      ctx.lineCap = "round";
      if (layer.strokeDash) ctx.setLineDash(layer.strokeDash);
      ctx.stroke(path);
    }
    return;
  }
  if (layer.gradient) {
    const { from, to, stops } = layer.gradient;
    const fill = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
    for (const stop of stops) fill.addColorStop(stop.offset, stop.color);
    ctx.fillStyle = fill;
    ctx.fill(path);
  } else if (layer.fill !== "none") {
    ctx.fillStyle = layer.fill ?? "#000";
    ctx.fill(path);
  }
  if (layer.stroke && layer.stroke !== "none" && (layer.strokeWidth ?? 1) > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth ?? 1;
    ctx.lineJoin = "round";
    if (layer.strokeDash) ctx.setLineDash(layer.strokeDash);
    ctx.stroke(path);
  }
}
