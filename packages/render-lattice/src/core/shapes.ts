import type { Point } from "./types.js";

/** Vertices of a regular polygon fitted to the logical selection rectangle. */
export function regularPolygonPoints(width: number, height: number, sides = 6): Point[] {
  const count = Math.max(3, Math.min(24, Math.round(Number.isFinite(sides) ? sides : 6)));
  const vertices = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  });
  const minX = Math.min(...vertices.map((p) => p.x)),
    maxX = Math.max(...vertices.map((p) => p.x));
  const minY = Math.min(...vertices.map((p) => p.y)),
    maxY = Math.max(...vertices.map((p) => p.y));
  return vertices.map((p) => ({
    x: ((p.x - minX) / (maxX - minX)) * width,
    y: ((p.y - minY) / (maxY - minY)) * height,
  }));
}
