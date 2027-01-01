import {
  mockupHomography,
  projectMockupPoint,
  type NativeMockupPerspective,
} from "../core/perspective.js";
import type { Point } from "../core/types.js";
import { svg, hrefRef, urlRef } from "./dom.js";
/** A piecewise-affine SVG mesh: identical vector markup for display and
 * serialization. No CSS 3D flattening differences, Canvas or image fallback. */
export function projectSvg(
  content: SVGElement,
  defs: SVGDefsElement,
  id: string,
  width: number,
  height: number,
  perspective: NativeMockupPerspective,
) {
  const m = mockupHomography(width, height, perspective);
  const source = svg("g", { id: id + "-source" }, [content]);
  defs.append(source);
  const result = svg("g", { "data-svg-perspective": "" });
  // Exact affine projection needs just two triangles. Projective distortion
  // subdivides the source in bounded tiles to approximate the homography.
  const n =
    Math.abs(m[6] * width) + Math.abs(m[7] * height) < 1e-7
      ? 1
      : Math.min(
          16,
          Math.max(6, Math.ceil((Math.abs(m[6] * width) + Math.abs(m[7] * height)) * 12)),
        );
  function triangle(src: [Point, Point, Point], dst: [Point, Point, Point], index: number) {
    const [s0, s1, s2] = src,
      [d0, d1, d2] = dst;
    const sx1 = s1.x - s0.x,
      sy1 = s1.y - s0.y,
      sx2 = s2.x - s0.x,
      sy2 = s2.y - s0.y,
      den = sx1 * sy2 - sy1 * sx2;
    const dx1 = d1.x - d0.x,
      dy1 = d1.y - d0.y,
      dx2 = d2.x - d0.x,
      dy2 = d2.y - d0.y;
    const a = (dx1 * sy2 - dx2 * sy1) / den,
      c = (sx1 * dx2 - sx2 * dx1) / den,
      b = (dy1 * sy2 - dy2 * sy1) / den,
      d = (sx1 * dy2 - sx2 * dy1) / den;
    const e = d0.x - a * s0.x - c * s0.y,
      f = d0.y - b * s0.x - d * s0.y;
    const clipId = id + "-triangle-" + index;
    defs.append(
      svg("clipPath", { id: clipId, clipPathUnits: "userSpaceOnUse" }, [
        svg("polygon", { points: dst.map((p) => `${p.x},${p.y}`).join(" ") }),
      ]),
    );
    result.append(
      svg("g", { "clip-path": urlRef(clipId) }, [
        svg("use", {
          href: hrefRef(source.id),
          transform: `matrix(${a} ${b} ${c} ${d} ${e} ${f})`,
        }),
      ]),
    );
  }
  let k = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = { x: (x * width) / n, y: (y * height) / n },
        b = { x: ((x + 1) * width) / n, y: a.y },
        c = { x: b.x, y: ((y + 1) * height) / n },
        d = { x: a.x, y: c.y };
      for (const tri of [
        [a, b, c],
        [a, c, d],
      ] as [Point, Point, Point][])
        triangle(tri, tri.map((p) => projectMockupPoint(m, p)) as [Point, Point, Point], k++);
    }
  return result;
}
