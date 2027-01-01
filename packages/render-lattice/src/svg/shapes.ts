import type { ShapeKind } from "../core/scene.js";
import { regularPolygonPoints } from "../core/shapes.js";
import type { Point } from "../core/types.js";
import { svg } from "./dom.js";
export function shapeElement(
  shape: ShapeKind,
  width: number,
  height: number,
  options: { path?: string; radius?: number; points?: readonly Point[]; sides?: number } = {},
): SVGElement {
  if (shape === "path") {
    if (!options.path) throw Error("Custom shape has no path");
    return svg("path", { d: options.path });
  }
  if (options.points?.length)
    return svg("polygon", { points: options.points.map((p) => `${p.x},${p.y}`).join(" ") });
  if (shape === "line") return svg("line", { x1: 0, y1: height / 2, x2: width, y2: height / 2 });
  if (shape === "polygon")
    return svg("polygon", {
      points: regularPolygonPoints(width, height, options.sides)
        .map((p) => `${p.x},${p.y}`)
        .join(" "),
    });
  if (shape === "rect")
    return svg("rect", {
      width,
      height,
      rx: Math.max(0, Math.min(options.radius ?? 0, width / 2, height / 2)),
    });
  if (shape === "ellipse" || shape === "circle") {
    const r = Math.min(width, height) / 2;
    return svg("ellipse", {
      cx: width / 2,
      cy: height / 2,
      rx: shape === "circle" ? r : width / 2,
      ry: shape === "circle" ? r : height / 2,
    });
  }
  if (shape === "triangle")
    return svg("polygon", { points: `${width / 2},0 ${width},${height} 0,${height}` });
  if (shape === "star")
    return svg("polygon", {
      points: Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5,
          r = i % 2 ? 0.42 : 1;
        return `${width * (0.5 + (Math.cos(a) * r) / 2)},${height * (0.5 + (Math.sin(a) * r) / 2)}`;
      }).join(" "),
    });
  if (shape === "heart")
    return svg("path", {
      d: `M${width / 2} ${height} C${width * 0.27} ${height * 0.75} 0 ${height * 0.48} 0 ${height * 0.26} C0 ${-height * 0.02} ${width * 0.31} ${-height * 0.09} ${width / 2} ${height * 0.22} C${width * 0.69} ${-height * 0.09} ${width} ${-height * 0.02} ${width} ${height * 0.26} C${width} ${height * 0.48} ${width * 0.73} ${height * 0.75} ${width / 2} ${height} Z`,
    });
  throw Error("Unsupported shape " + shape);
}
