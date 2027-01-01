import { finishes, type ResolvedLighting, type ResolvedMaterial } from "./material-parameters.js";
import type { Point } from "../core/types.js";

export type MaterialMask = (context: CanvasRenderingContext2D) => void;
export type MaterialInkBounds = { left: number; top: number; right: number; bottom: number };
export type MaterialRenderScene = {
  effect: ResolvedMaterial;
  light: ResolvedLighting;
  size: number;
  force2D?: boolean;
};
type Scene = MaterialRenderScene;
type Paint = MaterialMask;

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function parameters(scene: Scene, matrix: DOMMatrix, origin: Point, stroke: string) {
  const { effect, light, size } = scene;
  const fontSize = size * Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
  const pos = new DOMPoint(origin.x, origin.y).matrixTransform(matrix);
  const radians = (light.angle * Math.PI) / 180,
    elev = (light.elevation * Math.PI) / 180;
  const foil = effect.finish === "gold" || effect.finish === "silver",
    laser = effect.finish === "laser",
    raised = effect.finish === "emboss";
  return {
    fontSize,
    pos,
    lx: Math.cos(radians) * Math.cos(elev),
    ly: Math.sin(radians) * Math.cos(elev),
    lz: Math.sin(elev),
    colors: rgb(effect.color),
    strokeColor: rgb(stroke),
    power: light.power / 100,
    opacity: (effect.intensity / 100) * (1 - effect.texture / 125),
    depth: effect.depth / 100,
    roughness: effect.roughness / 100,
    texture: effect.texture / 100,
    radius: Math.min(
      128,
      ((fontSize * effect.depth) / 100) * (foil ? 0.022 : laser ? 0.013 : 0.065),
    ),
    foil,
    laser,
    raised,
  };
}

const VERTEX = `
attribute vec2 position;
varying vec2 uv;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
  uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
}`;

// A screen-space height field is derived from the antialiased glyph mask.
// The shader uses directional normals, metallic reflection bands, surface
// grain, recessed/raised contours and a small cast shadow, not SVG filters.
const FRAGMENT = `
precision mediump float;
uniform sampler2D mask;
uniform vec2 resolution;
uniform vec2 origin;
uniform vec3 baseColor;
uniform vec3 strokeColor;
uniform vec3 light;
uniform float power;
uniform float opacity;
uniform float depth;
uniform float roughness;
uniform float textureAmount;
uniform float radius;
uniform float fontSize;
uniform int finish;
varying vec2 uv;
float coverage(vec2 p) {
  return texture2D(mask, clamp(p, vec2(0.0), vec2(1.0))).a;
}
float heightAt(vec2 p, vec2 d) {
  return (coverage(p) * 4.0 + coverage(p+d) + coverage(p-d)
    + coverage(p+vec2(d.x,-d.y)) + coverage(p+vec2(-d.x,d.y))) / 8.0;
}
float grain(vec2 p) {
  return fract(sin(dot(mod(p, 251.0), vec2(12.9898,78.233))) * 437.58545);
}
void main() {
  vec2 pixel = 1.0 / resolution;
  vec2 p = uv * resolution;
  vec4 glyph = texture2D(mask, uv);
  float a = glyph.a;
  bool foil = finish == 1 || finish == 2;
  bool laser = finish == 3;
  bool raised = finish == 4;
  float direction = raised || foil ? 1.0 : -1.0;
  float n = grain(floor((p-origin) / max(1.0, fontSize*0.018)));
  vec2 d = pixel * max(0.65, radius * (0.22 + roughness * 0.6));
  float gx = heightAt(uv + vec2(d.x,0.0),d)-heightAt(uv-vec2(d.x,0.0),d);
  float gy = heightAt(uv + vec2(0.0,d.y),d)-heightAt(uv-vec2(0.0,d.y),d);
  vec3 normal = normalize(vec3(-vec2(gx,gy)*direction*depth*5.0, 1.0));
  float lambert = dot(normal, light);
  float edge = clamp((lambert-light.z)*power*1.6, -0.8, 0.8);
  vec3 col = baseColor;
  if (foil) {
    // Reflect an elongated environment light across a rough metal surface.
    vec3 halfVector = normalize(light+vec3(0.0,0.0,1.0));
    float highlight = pow(max(0.0,dot(normal, halfVector)), mix(36.0,5.0,roughness));
    vec2 axis = normalize(light.xy + vec2(0.00001,0.0));
    float t = dot((p-origin)/max(fontSize,1.0), axis) + light.z*0.55;
    float bands = pow(0.5+0.5*cos(t*10.0 + edge*0.6), mix(4.0,1.0,roughness));
    col = mix(col, col*mix(0.62,1.0,0.45+0.55*bands), power);
    col = mix(col, vec3(1.0,0.98,0.94),
      clamp(power*(bands*0.56 + highlight*0.42)*(1.0-roughness*0.65),0.0,0.88));
    col *= 1.0 + edge*0.7;
  } else if (laser) {
    col *= 0.78 + 0.23*n + edge*0.48;
  } else {
    col = mix(col, vec3(1.0,0.91,0.76), max(0.0,edge)*0.56);
    col *= 1.0 + min(0.0,edge)*0.85;
  }
  col *= 1.0 + (n-0.5)*textureAmount*(laser ? 0.65 : 0.23);
  // The existing stroke remains its authored color, with the same relief.
  col = mix(strokeColor * (1.0+edge*0.4),col,glyph.r);
  // Directional lip and (for raised relief) cast shadow, using the same
  // projected light angle and height as the existing global control.
  float relief = radius * clamp(length(light.xy)*1.414,0.0,1.414);
  vec2 shift = pixel * light.xy * relief * direction;
  float displaced = heightAt(uv-shift,d);
  float lip = displaced * (1.0-a) * power * depth * (foil ? 0.45 : 0.64);
  float shadow = raised || laser
    ? heightAt(uv+shift*1.4,d)*(1.0-a)*power*depth*0.55 : 0.0;
  if (laser) a *= 1.0-textureAmount*0.22*n;
  float outAlpha = clamp(a+lip+shadow,0.0,1.0);
  vec3 outColor = (col*a + vec3(1.0,0.93,0.79)*lip + baseColor*0.2*shadow)
    / max(a+lip+shadow,0.0001);
  gl_FragColor = vec4(clamp(outColor,0.0,1.0),outAlpha*opacity);
}`;

function compile(gl: WebGLRenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind);
  if (!shader) return;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return;
  }
  return shader;
}

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export class MaterialRenderer {
  readonly surface: HTMLCanvasElement;
  readonly mask: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D | null;
  readonly cpuSurface: HTMLCanvasElement;
  lastBackend: "webgl" | "canvas2d" | undefined;
  gl?: WebGLRenderingContext;
  program?: WebGLProgram;
  texture?: WebGLTexture;
  buffer?: WebGLBuffer;
  private disposed = false;
  uniforms = new Map<string, WebGLUniformLocation | null>();
  private textureWidth = 0;
  private textureHeight = 0;
  private attemptedGpu = false;

  private readonly onLost = (event: Event) => {
    event.preventDefault();
    this.program = undefined;
    this.texture = undefined;
    this.buffer = undefined;
  };
  private readonly onRestored = () => {
    if (!this.disposed) {
      try {
        this.initialize();
      } catch {
        /* Software rendering remains available. */
      }
    }
  };

  constructor(owner: Document = document) {
    this.surface = owner.createElement("canvas");
    this.mask = owner.createElement("canvas");
    this.cpuSurface = owner.createElement("canvas");
    this.context = this.mask.getContext("2d", { willReadFrequently: true });
    // One GPU context and reusable buffers per renderer, not per text layer.
    this.surface.addEventListener("webglcontextlost", this.onLost);
    this.surface.addEventListener("webglcontextrestored", this.onRestored);
  }

  initialize() {
    const gl = this.surface.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!gl || gl.isContextLost()) return;
    this.gl = gl;
    const vert = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const frag = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram(),
      buffer = gl.createBuffer(),
      texture = gl.createTexture();
    if (!vert || !frag || !program || !buffer || !texture) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      if (program) gl.deleteProgram(program);
      if (buffer) gl.deleteBuffer(buffer);
      if (texture) gl.deleteTexture(texture);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.uniforms.clear();
    this.gl = gl;
    this.program = program;
    this.texture = texture;
    this.buffer = buffer;
    this.textureWidth = this.textureHeight = 0;
  }

  get available() {
    return !!(this.context && this.gl && this.program && !this.gl.isContextLost());
  }

  draw(
    ctx: CanvasRenderingContext2D,
    maskPaint: Paint,
    scene: Scene,
    stroke: string,
    origin: Point,
    inkBounds?: MaterialInkBounds,
  ) {
    if (this.disposed) throw Error("Material renderer disposed");
    if (!(scene.size > 0) || !Number.isFinite(scene.size)) return;
    const { context } = this;
    if (!context) throw Error("Canvas 2D mask context unavailable");
    const fullW = ctx.canvas.width,
      fullH = ctx.canvas.height;
    if (!fullW || !fullH) return;
    const matrix = ctx.getTransform(),
      original = parameters(scene, matrix, origin, stroke);
    let left = 0,
      top = 0,
      right = fullW,
      bottom = fullH;
    // Text layout already measures actual native glyph ink. Transform its
    // bounds to screen pixels, retaining the entire height-field sampling
    // kernel, stroke/antialias bleed and original viewport boundary.
    if (inkBounds && Object.values(inkBounds).every(Number.isFinite)) {
      const { left: x0, top: y0, right: x1, bottom: y1 } = inkBounds;
      const corners = [
        new DOMPoint(x0, y0),
        new DOMPoint(x0, y1),
        new DOMPoint(x1, y0),
        new DOMPoint(x1, y1),
      ].map((point) => point.matrixTransform(matrix));
      const bleed = Math.ceil(original.radius * 4 + 5);
      left = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x))) - bleed);
      top = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))) - bleed);
      right = Math.min(fullW, Math.ceil(Math.max(...corners.map((p) => p.x))) + bleed);
      bottom = Math.min(fullH, Math.ceil(Math.max(...corners.map((p) => p.y))) + bleed);
    }
    const w = right - left,
      h = bottom - top;
    if (!(w > 0 && h > 0)) return;
    const clipped = new DOMMatrix([
      matrix.a,
      matrix.b,
      matrix.c,
      matrix.d,
      matrix.e - left,
      matrix.f - top,
    ]);
    if (this.mask.width !== w) this.mask.width = w;
    if (this.mask.height !== h) this.mask.height = h;
    context.resetTransform();
    context.clearRect(0, 0, w, h);
    context.save();
    context.setTransform(clipped);
    maskPaint(context);
    context.restore();
    const p = parameters(scene, clipped, origin, stroke);
    if (!scene.force2D) {
      try {
        if (!this.attemptedGpu) {
          this.attemptedGpu = true;
          this.initialize();
        }
        if (this.drawGpu(ctx, scene, p, w, h, left, top)) {
          this.lastBackend = "webgl";
          return;
        }
      } catch {
        // A driver failure is not a reason to change our rendering engine.
      }
    }
    this.drawCpu(ctx, p, w, h, left, top);
    this.lastBackend = "canvas2d";
  }

  private drawGpu(
    ctx: CanvasRenderingContext2D,
    scene: Scene,
    p: ReturnType<typeof parameters>,
    w: number,
    h: number,
    offsetX: number,
    offsetY: number,
  ) {
    const { gl, program, texture } = this;
    if (!this.available || !gl || !program || !texture) return false;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (w > max || h > max || w * h > 12_000_000) return false;
    if (this.surface.width !== w) this.surface.width = w;
    if (this.surface.height !== h) this.surface.height = h;
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (this.textureWidth === w && this.textureHeight === h) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.mask);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.mask);
      this.textureWidth = w;
      this.textureHeight = h;
    }
    const locate = (name: string) => {
      if (!this.uniforms.has(name)) this.uniforms.set(name, gl.getUniformLocation(program, name));
      return this.uniforms.get(name) ?? null;
    };
    const scalar = (name: string, value: number) => gl.uniform1f(locate(name), value);
    gl.uniform1i(locate("mask"), 0);
    gl.uniform2f(locate("resolution"), w, h);
    gl.uniform2f(locate("origin"), p.pos.x, p.pos.y);
    gl.uniform3fv(locate("baseColor"), p.colors);
    gl.uniform3fv(locate("strokeColor"), p.strokeColor);
    gl.uniform3f(locate("light"), p.lx, p.ly, p.lz);
    gl.uniform1i(locate("finish"), finishes.indexOf(scene.effect.finish));
    scalar("power", p.power);
    scalar("opacity", p.opacity);
    scalar("depth", p.depth);
    scalar("roughness", p.roughness);
    scalar("textureAmount", p.texture);
    scalar("fontSize", p.fontSize);
    scalar("radius", p.radius);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) return false;
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(this.surface, offsetX, offsetY);
    ctx.restore();
    return true;
  }

  /** Software equivalent of the GPU heightfield shader. Read the native glyph
   * mask once, shade only its nonempty bounding area plus relief bleed, then
   * composite with drawImage so the caller's clip and alpha remain effective. */
  private drawCpu(
    ctx: CanvasRenderingContext2D,
    p: ReturnType<typeof parameters>,
    w: number,
    h: number,
    offsetX: number,
    offsetY: number,
  ) {
    const source = this.context!.getImageData(0, 0, w, h).data;
    let left = w,
      top = h,
      right = -1,
      bottom = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!source[(y * w + x) * 4 + 3]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    if (right < left || bottom < top) return;
    const {
      fontSize,
      pos,
      lx,
      ly,
      lz,
      colors,
      strokeColor,
      power,
      opacity,
      depth,
      roughness,
      texture,
      radius,
      foil,
      laser,
      raised,
    } = p;
    const direction = raised || foil ? 1 : -1;
    const d = Math.max(0.65, radius * (0.22 + roughness * 0.6));
    const relief = radius * Math.min(1.414, Math.hypot(lx, ly) * 1.414);
    const shiftX = lx * relief * direction;
    const shiftY = ly * relief * direction;
    const bleed = Math.ceil(Math.max(Math.abs(shiftX), Math.abs(shiftY)) * 1.4 + d * 2 + 2);
    left = Math.max(0, left - bleed);
    top = Math.max(0, top - bleed);
    right = Math.min(w - 1, right + bleed);
    bottom = Math.min(h - 1, bottom + bleed);
    const width = right - left + 1,
      height = bottom - top + 1;
    if (this.cpuSurface.width !== width) this.cpuSurface.width = width;
    if (this.cpuSurface.height !== height) this.cpuSurface.height = height;
    const scratch = this.cpuSurface.getContext("2d");
    if (!scratch) return;
    const image = scratch.createImageData(width, height),
      output = image.data;
    const sample = (x: number, y: number) =>
      source[(Math.round(clamp(y, 0, h - 1)) * w + Math.round(clamp(x, 0, w - 1))) * 4 + 3] / 255;
    const field = (x: number, y: number) =>
      (sample(x, y) * 4 +
        sample(x + d, y + d) +
        sample(x - d, y - d) +
        sample(x + d, y - d) +
        sample(x - d, y + d)) /
      8;
    const halfLength = Math.hypot(lx, ly, lz + 1) || 1,
      axisLength = Math.hypot(lx + 0.00001, ly) || 1;
    const hx = lx / halfLength,
      hy = ly / halfLength,
      hz = (lz + 1) / halfLength;
    const ax = (lx + 0.00001) / axisLength,
      ay = ly / axisLength;
    const grainScale = Math.max(1, fontSize * 0.018);
    const bandExponent = mix(4, 1, roughness),
      glossExponent = mix(36, 5, roughness);
    const white = [1, 0.98, 0.94],
      cream = [1, 0.91, 0.76],
      lipColor = [1, 0.93, 0.79];
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const i = (y * w + x) * 4,
          j = ((y - top) * width + x - left) * 4;
        let a = source[i + 3] / 255;
        const lip = field(x - shiftX, y - shiftY) * (1 - a) * power * depth * (foil ? 0.45 : 0.64);
        const shadow =
          raised || laser
            ? field(x + shiftX * 1.4, y + shiftY * 1.4) * (1 - a) * power * depth * 0.55
            : 0;
        if (a + lip + shadow < 1 / 255) continue;
        const nx = -(field(x + d, y) - field(x - d, y)) * direction * depth * 5,
          ny = -(field(x, y + d) - field(x, y - d)) * direction * depth * 5;
        const normalLength = Math.hypot(nx, ny, 1);
        const edge = clamp(((nx * lx + ny * ly + lz) / normalLength - lz) * power * 1.6, -0.8, 0.8);
        const gx = Math.floor((x - pos.x) / grainScale),
          gy = Math.floor((y - pos.y) / grainScale);
        const noise =
          Math.sin((((gx % 251) + 251) % 251) * 12.9898 + (((gy % 251) + 251) % 251) * 78.233) *
          437.58545;
        const n = noise - Math.floor(noise);
        const highlight = foil
          ? Math.pow(Math.max(0, (nx * hx + ny * hy + hz) / normalLength), glossExponent)
          : 0;
        const t = ((x - pos.x) * ax + (y - pos.y) * ay) / Math.max(fontSize, 1) + lz * 0.55;
        const bands = foil ? Math.pow(0.5 + 0.5 * Math.cos(t * 10 + edge * 0.6), bandExponent) : 0;
        if (laser) a *= 1 - texture * 0.22 * n;
        const alpha = a + lip + shadow;
        for (let c = 0; c < 3; c++) {
          let color = colors[c];
          if (foil) {
            color = mix(color, color * mix(0.62, 1, 0.45 + 0.55 * bands), power);
            color = mix(
              color,
              white[c],
              clamp(power * (bands * 0.56 + highlight * 0.42) * (1 - roughness * 0.65), 0, 0.88),
            );
            color *= 1 + edge * 0.7;
          } else if (laser) color *= 0.78 + 0.23 * n + edge * 0.48;
          else {
            color = mix(color, cream[c], Math.max(0, edge) * 0.56);
            color *= 1 + Math.min(0, edge) * 0.85;
          }
          color *= 1 + (n - 0.5) * texture * (laser ? 0.65 : 0.23);
          color = mix(strokeColor[c] * (1 + edge * 0.4), color, source[i] / 255);
          output[j + c] =
            clamp(
              (color * a + lipColor[c] * lip + colors[c] * 0.2 * shadow) / Math.max(alpha, 0.0001),
            ) * 255;
        }
        output[j + 3] = clamp(alpha) * opacity * 255;
      }
    scratch.putImageData(image, 0, 0);
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(this.cpuSurface, offsetX + left, offsetY + top);
    ctx.restore();
  }

  /** Releases the actual GPU allocation and all reusable CPU surfaces.
   * Explicit lifetime is important for applications with multiple editors. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.surface.removeEventListener("webglcontextlost", this.onLost);
    this.surface.removeEventListener("webglcontextrestored", this.onRestored);
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      if (this.texture) gl.deleteTexture(this.texture);
      if (this.buffer) gl.deleteBuffer(this.buffer);
      if (this.program) gl.deleteProgram(this.program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    this.gl = undefined;
    this.texture = undefined;
    this.buffer = undefined;
    this.program = undefined;
    this.uniforms.clear();
    this.mask.width = this.mask.height = 0;
    this.surface.width = this.surface.height = 0;
    this.cpuSurface.width = this.cpuSurface.height = 0;
  }
}
