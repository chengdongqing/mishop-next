import { defaultSurface, hexRgb, shadePbr, surfaceAlpha, surfacePattern, texturePatterns, sampleTexture, textureUV, type MaterialTextureAtlas } from "material-lattice";
import { GPUTextureSurface, prepareGPUProgram, readyGPUProgram } from "./surface.js";
import { materialShader } from "./material-shader.js";
import { finishes, type ResolvedLighting, type ResolvedMaterial } from "./material-parameters.js";
import { isProceduralFinish, proceduralChannel } from "./procedural-material.js";
import type { Point } from "../core/types.js";

export type MaterialMask = (context: CanvasRenderingContext2D) => void;
export type MaterialInkBounds = { left: number; top: number; right: number; bottom: number };
export type MaterialRenderScene = {
  effect: ResolvedMaterial;
  light: ResolvedLighting;
  size: number;
  force2D?: boolean;
  atlas?: MaterialTextureAtlas;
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
  const procedural = isProceduralFinish(effect.finish);
  const foil = effect.finish === "gold" || effect.finish === "silver" || procedural,
    laser = effect.finish === "laser",
    raised = effect.finish === "emboss";
  return {
    finish: effect.finish,
    surface: effect.surface,
    atlas: scene.atlas,
    fontSize,
    pos,
    lx: Math.cos(radians) * Math.cos(elev),
    ly: Math.sin(radians) * Math.cos(elev),
    lz: Math.sin(elev),
    colors: rgb(effect.color),
    strokeColor: rgb(stroke),
    power: light.power / 100,
    opacity: (effect.intensity / 100) * (procedural ? 1 : 1 - effect.texture / 125),
    depth: Math.abs(effect.depth) / 100,
    direction: effect.finish === "custom" ? Math.sign(effect.depth) || 1 : raised || foil ? 1 : -1,
    metallic: (effect.metallic ?? 0) / 100,
    iridescence: (effect.iridescence ?? 0) / 100,
    roughness: effect.roughness / 100,
    texture: effect.texture / 100,
    radius: Math.min(
      128,
      ((fontSize * Math.abs(effect.depth)) / 100) * (effect.finish === "custom" ? 0.065 : foil ? 0.022 : laser ? 0.013 : 0.065),
    ),
    foil,
    laser,
    raised,
  };
}

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export class MaterialRenderer {
  readonly surface: HTMLCanvasElement;
  readonly mask: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D | null;
  readonly cpuSurface: HTMLCanvasElement;
  lastBackend: "webgpu" | "canvas2d" | undefined;
  private gpu?: GPUTextureSurface;
  private disposed = false;
  private fallbackAtlas?: HTMLCanvasElement;

  constructor(owner: Document = document) {
    this.surface = owner.createElement("canvas");
    this.mask = owner.createElement("canvas");
    this.cpuSurface = owner.createElement("canvas");
    this.context = this.mask.getContext("2d", { willReadFrequently: true });
  }

  async prepareGPU() { return !!(await prepareGPUProgram(materialShader)); }
  get available() { return !this.disposed && !!readyGPUProgram(materialShader); }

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
        if (this.drawGpu(ctx, scene, p, w, h, left, top)) {
          this.lastBackend = "webgpu";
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
    const program = readyGPUProgram(materialShader);
    if (!program) {
      void this.prepareGPU();
      return false;
    }
    if (w * h > 12_000_000) return false;
    if (this.gpu?.program !== program) {
      this.gpu?.dispose();
      this.gpu = new GPUTextureSurface(this.surface, program, 176);
    }
    const surface=p.surface ?? defaultSurface();
    const uniforms = new Float32Array([
      w,h,p.pos.x,p.pos.y,
      ...p.colors,p.power,
      ...p.strokeColor,p.opacity,
      p.lx,p.ly,p.lz,p.depth,
      p.roughness,p.texture,p.radius,p.fontSize,
      finishes.indexOf(scene.effect.finish),p.direction,p.metallic,p.iridescence,
      surface.specular,surface.ior,surface.opacity,surface.transmission,
      surface.occlusion,surface.emission,surface.clearcoat,surface.subsurface,
      ...hexRgb(surface.emissionColor),surface.anisotropy,
      texturePatterns.indexOf(surface.pattern),surface.textureScale,surface.textureAngle,p.surface?1:0,
      surface.normalStrength,surface.heightStrength,scene.atlas&&scene.atlas.tile>1?1:0,0,
    ]);
    if(!this.fallbackAtlas){this.fallbackAtlas=this.surface.ownerDocument.createElement("canvas");this.fallbackAtlas.width=4;this.fallbackAtlas.height=2;const ctx=this.fallbackAtlas.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,4,2);ctx.fillStyle="#8080ff";ctx.fillRect(1,0,1,1);ctx.fillStyle="#808080";ctx.fillRect(2,0,1,1);}
    this.gpu.draw(this.mask,w,h,uniforms,scene.atlas?.canvas??this.fallbackAtlas);
    ctx.save();
    ctx.resetTransform();
    try { ctx.drawImage(this.surface, offsetX, offsetY); }
    finally { ctx.restore(); }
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
    const direction = p.direction;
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
        let nx = -(field(x + d, y) - field(x - d, y)) * direction * depth * 5,
          ny = -(field(x, y + d) - field(x, y - d)) * direction * depth * 5;
        const scale=Math.max(fontSize,1), ux=(x-pos.x)/scale, uy=(y-pos.y)/scale;
        const surface=p.surface;
        const pattern=surface ? surfacePattern(surface.pattern,ux,uy,surface.textureScale,surface.textureAngle):.5;
        if(surface && surface.pattern!=="none"){
          const s=(a:number,b:number)=>surfacePattern(surface.pattern,a,b,surface.textureScale,surface.textureAngle);
          const delta=1/scale;
          nx-=(s(ux+delta,uy)-s(ux-delta,uy))*surface.heightStrength/100*texture*1.8;
          ny-=(s(ux,uy+delta)-s(ux,uy-delta))*surface.heightStrength/100*texture*1.8;
        }
        const uv=surface&&p.atlas&&p.atlas.tile>1 ? textureUV(ux,uy,surface):undefined;
        const map=(slot:import("material-lattice").TextureSlot)=>uv&&p.atlas?sampleTexture(p.atlas,slot,...uv):[1,1,1] as const;
        if(surface&&p.atlas&&uv){
          const normal=map("normal");
          nx+=(normal[0]*2-1)*surface.normalStrength/100;
          ny+=(normal[1]*2-1)*surface.normalStrength/100;
          const delta=1/Math.max(1,p.atlas.tile);
          const height=(a:number,b:number)=>sampleTexture(p.atlas!,"height",a,b)[0];
          nx-=(height(uv[0]+delta,uv[1])-height(uv[0]-delta,uv[1]))*surface.heightStrength/40;
          ny-=(height(uv[0],uv[1]+delta)-height(uv[0],uv[1]-delta))*surface.heightStrength/40;
        }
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
        let pbr:ReturnType<typeof shadePbr>|undefined;
        if(surface){
          const baseMap=uv?map("baseColor"):[1,1,1];
          const emissionMap=uv?map("emission"):[1,1,1];
          const shadedSurface=uv?{...surface,occlusion:100*(1-(1-surface.occlusion/100)*map("occlusion")[0]),emissionColor:"#"+hexRgb(surface.emissionColor).map((c,i)=>Math.round(c*emissionMap[i]*255).toString(16).padStart(2,"0")).join("")}:surface;
          pbr=shadePbr(colors.map((c,i)=>c*baseMap[i]*(1+(pattern-.5)*texture*1.15)) as unknown as [number,number,number],[nx,ny,1],[lx,ly,lz],[0,0,1],p.metallic*(uv?map("metallic")[0]:1),roughness*(uv?map("roughness")[0]:1),shadedSurface,power);
        }
        for (let c = 0; c < 3; c++) {
          let color = colors[c];
          if (pbr) {
            const phase=ux*.52+uy*.23+lx*.64-ly*.31;
            color=mix(pbr[c],.64+.22*Math.cos(2*Math.PI*(phase+c/3)),p.iridescence*power*.6);
          } else if (isProceduralFinish(p.finish)) {
            const scale = Math.max(fontSize, 1);
            const line = Math.sin(Math.floor((y - pos.y) / Math.max(1, scale / 180)) * 12.9898) * 437.58545;
            const brush = (line - Math.floor(line) - 0.5) * 0.15 * texture;
            color = proceduralChannel(p.finish, color, c, (x - pos.x) / scale, (y - pos.y) / scale, lx, ly, power, roughness, brush, edge, p.metallic, p.iridescence);
          } else if (foil) {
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
        output[j + 3] = clamp(alpha) * opacity * (surface ? surfaceAlpha(surface,1/normalLength)*map("opacity")[0]:1) * 255;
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
    this.gpu?.dispose();
    this.gpu = undefined;
    this.mask.width = this.mask.height = 0;
    this.surface.width = this.surface.height = 0;
    this.cpuSurface.width = this.cpuSurface.height = 0;
  }
}
