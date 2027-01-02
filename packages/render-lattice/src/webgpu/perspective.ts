import { GPUTextureSurface, prepareGPUProgram, readyGPUProgram } from "./surface.js";
import { perspectiveShader } from "./perspective-shader.js";
import {
  inverseMockupHomography,
  mockupHomography,
  projectMockupPoint,
  projectSurfaceLocal,
  mockupBends,
  hasMockupBend,
  mockupBoundary,
  mockupProjectedBoundary,
  mockupCurveAngle,
  type Matrix3,
} from "../core/perspective.js";
import type { NativeMockupPerspective } from "../core/perspective.js";
import type { Point } from "../core/types.js";

export type PerspectiveRaster = {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
};
function gpuRender(
  gpu: GPUTextureSurface, source: HTMLCanvasElement, matrix: Matrix3,
  left: number, top: number, w: number, h: number, res: number,
  localW: number, localH: number, perspective: NativeMockupPerspective,
) {
  const m = inverseMockupHomography(matrix);
  const [bendTop,bendBottom]=mockupBends(perspective);
  return gpu.draw(source,w,h,new Float32Array([
    w,h,left,top,localW,localH,res,mockupCurveAngle(perspective.curvature),
    m[0],m[1],m[2],bendTop,m[3],m[4],m[5],bendBottom,m[6],m[7],m[8],0,
  ]));
}

function triangle(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  src: Point[],
  dest: Point[],
) {
  const [s0, s1, s2] = src,
    [d0, d1, d2] = dest;
  const den = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y);
  if (Math.abs(den) < 1e-8) return;
  const a = ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / den;
  const c = ((s1.x - s0.x) * (d2.x - d0.x) - (s2.x - s0.x) * (d1.x - d0.x)) / den;
  const b = ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / den;
  const d = ((s1.x - s0.x) * (d2.y - d0.y) - (s2.x - s0.x) * (d1.y - d0.y)) / den;
  const e = d0.x - a * s0.x - c * s0.y,
    f = d0.y - b * s0.x - d * s0.y;
  // Slight overlap in device pixels removes antialiased cracks. The projected
  // quadrilateral's outer clip keeps its silhouette exact.
  const cx = (d0.x + d1.x + d2.x) / 3,
    cy = (d0.y + d1.y + d2.y) / 3;
  ctx.save();
  ctx.beginPath();
  for (const [index, p] of dest.entries()) {
    const dx = p.x - cx,
      dy = p.y - cy,
      len = Math.hypot(dx, dy) || 1;
    const x = p.x + (0.8 * dx) / len,
      y = p.y + (0.8 * dy) / len;
    if (index) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(a, b, c, d, e, f);
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(source, 0, 0);
  ctx.restore();
}
function meshRender(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
  matrix: Matrix3,
  left: number,
  top: number,
  w: number,
  h: number,
  res: number,
  localW: number,
  localH: number,
  perspective: NativeMockupPerspective,
) {
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.resetTransform();
  ctx.clearRect(0, 0, w, h);
  const projected = (p: Point) => {
    const q = projectMockupPoint(matrix, projectSurfaceLocal({
      x:p.x/source.width*localW,y:p.y/source.height*localH,
    },localW,localH,perspective));
    return { x: (q.x - left) * res, y: (q.y - top) * res };
  };
  const divisions = Math.min(24, Math.max(8, Math.ceil(Math.max(w, h) / 45)));
  const curvature=perspective.curvature??0;
  const columns=curvature?Math.max(32,divisions):divisions;
  const quad = mockupBoundary(source.width,source.height,hasMockupBend(perspective)?columns:1).map(projected);
  ctx.save();
  ctx.beginPath();
  quad.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  // Adaptive subdivisions preserve interior projective geometry, including
  // when GPU/WebGPU is unavailable. No SVG or external CSS warp is involved.
  const rows = curvature && Math.abs(matrix[6]*localW)+Math.abs(matrix[7]*localH)<1e-7
    ? (hasMockupBend(perspective)?4:1) : divisions;
  const row: Point[][] = [];
  for (let y = 0; y <= rows; y++)
    row.push(
      Array.from({ length: columns + 1 }, (_, x) =>
        projected({ x: (source.width * x) / columns, y: (source.height * y) / rows }),
      ),
    );
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      const a = { x: (source.width * x) / columns, y: (source.height * y) / rows },
        b = { x: (source.width * (x + 1)) / columns, y: a.y },
        c = { x: b.x, y: (source.height * (y + 1)) / rows },
        d = { x: a.x, y: c.y };
      triangle(ctx, source, [a, b, c], [row[y][x], row[y][x + 1], row[y + 1][x + 1]]);
      triangle(ctx, source, [a, c, d], [row[y][x], row[y + 1][x + 1], row[y + 1][x]]);
    }
  ctx.restore();
  return canvas;
}
/** Reuse one GPU context or one CPU mesh buffer for all layers in a model
 * frame. Source is already clipped/masked and opacity is applied once by the
 * destination compositor. The exact same homography drives editor handles. */
export class PerspectivePainter {
  private gpu?: GPUTextureSurface;
  private mesh?: HTMLCanvasElement;
  private disposed=false;
  lastBackend: "webgpu" | "canvas2d" | undefined;
  /** A temporary caller-local comparison, never a global export preference.
   * Releasing an existing GPU context also prevents hidden GPU work while the
   * editor is in its explicit Canvas 2D mode. */
  constructor(private readonly owner: Document = document, private force2D = false) {}
  async prepareGPU() { return !this.force2D && !!(await prepareGPUProgram(perspectiveShader)); }
  setForce2D(force2D: boolean) {
    if (this.force2D === force2D) return;
    this.force2D = force2D;
    if (force2D) this.releaseGPU();
  }
  draw(
    source: HTMLCanvasElement,
    p: NativeMockupPerspective,
    width: number,
    height: number,
    resolution: number,
    options: { maxPixels?: number; maxDimension?: number; force2D?:boolean } = {},
  ): PerspectiveRaster {
    if(this.disposed)throw Error("Perspective renderer disposed");
    const matrix = mockupHomography(width, height, p);
    const curvature = p.curvature ?? 0;
    mockupCurveAngle(curvature);
    const points = mockupProjectedBoundary(width,height,p,matrix);
    const left = Math.min(...points.map((q) => q.x)),
      top = Math.min(...points.map((q) => q.y));
    const localWidth = Math.max(...points.map((q) => q.x)) - left,
      localHeight = Math.max(...points.map((q) => q.y)) - top;
    const maxDimension = Math.min(12_000, Math.max(1, options.maxDimension ?? 4096));
    const maxPixels = Math.min(40_000_000, Math.max(1, options.maxPixels ?? 4_000_000));
    const res = Math.min(
      resolution,
      maxDimension / Math.max(localWidth, localHeight),
      Math.sqrt(maxPixels / (localWidth * localHeight)),
    );
    if (!(res > 0) || !Number.isFinite(res)) throw Error("Invalid perspective raster scale");
    const w = Math.max(1, Math.ceil(localWidth * res)),
      h = Math.max(1, Math.ceil(localHeight * res));
    let canvas: HTMLCanvasElement | undefined;
    if (!(options.force2D ?? this.force2D)) {
      const program = readyGPUProgram(perspectiveShader);
      if (!program) void this.prepareGPU();
      else try {
        if (this.gpu?.program !== program) {
          this.releaseGPU();
          this.gpu = new GPUTextureSurface(this.owner.createElement("canvas"),program,80);
        }
        canvas = gpuRender(this.gpu, source, matrix, left, top, w, h, res, width, height, p);
        this.lastBackend="webgpu";
      } catch { this.releaseGPU(); }
    }
    if (!canvas) {
      this.lastBackend="canvas2d";
      canvas = meshRender(
        (this.mesh ??= this.owner.createElement("canvas")),
        source,
        matrix,
        left,
        top,
        w,
        h,
        res,
        width,
        height,
        p,
      );
    }
    return { canvas, left, top, width: w / res, height: h / res };
  }
  private releaseGPU() {
    if (!this.gpu) return;
    this.gpu.dispose();
    this.gpu = undefined;
  }
  dispose() {
    if(this.disposed)return;
    this.disposed=true;
    this.releaseGPU();
    if (this.mesh) this.mesh.width = this.mesh.height = 0;
    this.mesh = undefined;
  }
}
