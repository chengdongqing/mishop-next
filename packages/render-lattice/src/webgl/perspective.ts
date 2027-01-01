import {
  inverseMockupHomography,
  mockupHomography,
  projectMockupPoint,
  type Matrix3,
} from "../core/perspective.js";
import type { NativeMockupPerspective } from "../core/perspective.js";
import type { Point } from "../core/types.js";

const vertex = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const fragment = `precision highp float;
uniform sampler2D tex;
uniform vec2 rasterSize,offset,localSize;
uniform float resolution;
uniform vec3 row0,row1,row2;
void main(){
 vec2 dst=vec2(gl_FragCoord.x,rasterSize.y-gl_FragCoord.y)/resolution+offset;
 vec3 point=vec3(dst,1.);
 float divisor=dot(row2,point);
 if(abs(divisor)<0.000001)discard;
 vec2 src=vec2(dot(row0,point),dot(row1,point))/divisor;
 if(any(lessThan(src,vec2(0.)))||any(greaterThanEqual(src,localSize)))discard;
 gl_FragColor=texture2D(tex,src/localSize);
}`;
function shader(gl: WebGLRenderingContext, type: number, source: string) {
  const result = gl.createShader(type);
  if (!result) throw Error("Perspective shader unavailable");
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS))
    throw Error("Perspective shader compile failed");
  return result;
}
export type PerspectiveRaster = {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
};
type GPU = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  buffer: WebGLBuffer;
  vertex: WebGLShader;
  fragment: WebGLShader;
};
function makeGPU(owner:Document): GPU {
  const canvas = owner.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    antialias: false,
  });
  if (!gl) throw Error("WebGL unavailable");
  try {
    const vs = shader(gl, gl.VERTEX_SHADER, vertex),
      fs = shader(gl, gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    if (!program) throw Error("Perspective program unavailable");
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error("Perspective program link failed");
    gl.useProgram(program);
    const buffer = gl.createBuffer(),
      texture = gl.createTexture();
    if (!buffer || !texture) throw Error("Perspective GPU buffers unavailable");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const index = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, "tex"), 0);
    return { canvas, gl, program, texture, buffer, vertex: vs, fragment: fs };
  } catch (error) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    throw error;
  }
}
function gpuRender(
  gpu: GPU,
  source: HTMLCanvasElement,
  matrix: Matrix3,
  left: number,
  top: number,
  w: number,
  h: number,
  res: number,
  localW: number,
  localH: number,
) {
  const { gl, canvas, program } = gpu;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const inverse = inverseMockupHomography(matrix);
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gpu.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  const u2 = (n: string, x: number, y: number) =>
    gl.uniform2f(gl.getUniformLocation(program, n), x, y);
  const u3 = (n: string, x: number, y: number, z: number) =>
    gl.uniform3f(gl.getUniformLocation(program, n), x, y, z);
  u2("rasterSize", w, h);
  u2("offset", left, top);
  u2("localSize", localW, localH);
  gl.uniform1f(gl.getUniformLocation(program, "resolution"), res);
  u3("row0", inverse[0], inverse[1], inverse[2]);
  u3("row1", inverse[3], inverse[4], inverse[5]);
  u3("row2", inverse[6], inverse[7], inverse[8]);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
    throw Error("Perspective GPU render failed");
  return canvas;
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
) {
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.resetTransform();
  ctx.clearRect(0, 0, w, h);
  const projected = (p: Point) => {
    const q = projectMockupPoint(matrix, {
      x: (p.x / source.width) * localW,
      y: (p.y / source.height) * localH,
    });
    return { x: (q.x - left) * res, y: (q.y - top) * res };
  };
  const quad = [
    { x: 0, y: 0 },
    { x: source.width, y: 0 },
    { x: source.width, y: source.height },
    { x: 0, y: source.height },
  ].map(projected);
  ctx.save();
  ctx.beginPath();
  quad.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.clip();
  // Adaptive subdivisions preserve interior projective geometry, including
  // when GPU/WebGL is unavailable. No SVG or external CSS warp is involved.
  const divisions = Math.min(24, Math.max(8, Math.ceil(Math.max(w, h) / 45)));
  const row: Point[][] = [];
  for (let y = 0; y <= divisions; y++)
    row.push(
      Array.from({ length: divisions + 1 }, (_, x) =>
        projected({ x: (source.width * x) / divisions, y: (source.height * y) / divisions }),
      ),
    );
  for (let y = 0; y < divisions; y++)
    for (let x = 0; x < divisions; x++) {
      const a = { x: (source.width * x) / divisions, y: (source.height * y) / divisions },
        b = { x: (source.width * (x + 1)) / divisions, y: a.y },
        c = { x: b.x, y: (source.height * (y + 1)) / divisions },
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
  private gpu?: GPU;
  private unsupported = false;
  private mesh?: HTMLCanvasElement;
  private disposed=false;
  lastBackend: "webgl" | "canvas2d" | undefined;
  /** A temporary caller-local comparison, never a global export preference.
   * Releasing an existing GPU context also prevents hidden GPU work while the
   * editor is in its explicit Canvas 2D mode. */
  constructor(private readonly owner: Document = document, private force2D = false) {}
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
    const points = [p.tl, p.tr, p.br, p.bl];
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
    if (!(options.force2D ?? this.force2D) && !this.unsupported) {
      try {
        this.gpu ??= makeGPU(this.owner);
        canvas = gpuRender(this.gpu, source, matrix, left, top, w, h, res, width, height);
        this.lastBackend="webgl";
      } catch {
        this.releaseGPU();
        this.unsupported = true;
      }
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
      );
    }
    return { canvas, left, top, width: w / res, height: h / res };
  }
  private releaseGPU() {
    if (!this.gpu) return;
    const { gl, texture, buffer, program, vertex, fragment, canvas } = this.gpu;
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.width = canvas.height = 0;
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
