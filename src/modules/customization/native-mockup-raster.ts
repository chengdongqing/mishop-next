/** Export the actual live native artwork, not a screenshot: raster callback
 * comes from the original SVG/embedded-resource Canvas renderer. Perspective
 * uses the exact inverse homography of live CSS projection and GPU sampling. */
import {
  isNativeMockupImageUrl,
  nativeMockupPlacement,
  type NativeMockupComposition,
  type NativeMockupLayer,
} from "./native-mockup";
import { inverseMockupHomography, mockupHomography } from "./native-mockup-perspective";
type Raster = (artworkId: number) => Promise<HTMLCanvasElement | OffscreenCanvas>;
type Source = HTMLCanvasElement | OffscreenCanvas | HTMLImageElement;
const MAX_PIXELS = 40_000_000,
  MAX_EXPORT_PIXELS = 80_000_000;
type Rect = { left: number; top: number; width: number; height: number };
export function mockupRasterFit(
  sw: number,
  sh: number,
  w: number,
  h: number,
  stretch = false,
): Rect {
  if (![sw, sh, w, h].every((v) => Number.isFinite(v) && v > 0))
    throw Error("Invalid artwork dimensions");
  const scale = Math.min(w / sw, h / sh),
    width = stretch ? w : sw * scale,
    height = stretch ? h : sh * scale;
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}
function dimensions(source: Source) {
  return source instanceof HTMLImageElement
    ? { width: source.naturalWidth, height: source.naturalHeight }
    : source;
}
function checkedCanvas(width: number, height: number) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 12000 ||
    height > 12000 ||
    width * height > MAX_PIXELS
  )
    throw Error("Mockup raster exceeds browser budget");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
async function loadImage(url: string, width: number, height: number) {
  if (!isNativeMockupImageUrl(url)) throw Error("Unapproved mockup raster URL");
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.naturalWidth !== width || image.naturalHeight !== height)
    throw Error("Mockup image dimensions changed");
  return image;
}
const vertex = `attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}`;
const fragment = `precision highp float;
uniform sampler2D tex;
uniform vec2 rasterSize;
uniform vec2 offset;
uniform vec3 row0,row1,row2;
uniform vec4 fit;
uniform vec4 clipRect;
uniform vec2 localSize;
void main(){
 vec2 dst=vec2(gl_FragCoord.x,rasterSize.y-gl_FragCoord.y)+offset;
 vec3 point=vec3(dst,1.0);
 float div=dot(row2,point);
 if(abs(div)<0.000001)discard;
 vec2 src=vec2(dot(row0,point),dot(row1,point))/div;
 if(any(lessThan(src,vec2(0.0)))||any(greaterThanEqual(src,localSize)))discard;
 if(any(lessThan(src,clipRect.xy))||any(greaterThanEqual(src,clipRect.xy+clipRect.zw)))discard;
 vec2 uv=(src-fit.xy)/fit.zw;
 if(any(lessThan(uv,vec2(0.0)))||any(greaterThanEqual(uv,vec2(1.0))))discard;
 gl_FragColor=texture2D(tex,uv);
}`;
function shader(gl: WebGLRenderingContext, type: number, source: string) {
  const s = gl.createShader(type);
  if (!s) throw Error("WebGL shader unavailable");
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    throw Error("Device does not support verified perspective shader");
  }
  return s;
}
/** GPU warp in unrotated layer-local coordinates. The Canvas2D caller rotates
 * about original centre after warp and composites opacity exactly once. */
function warp(layer: NativeMockupLayer, source: Source, fit: Rect) {
  const p = layer.perspective;
  if (!p) throw Error("Missing perspective");
  const matrix = inverseMockupHomography(mockupHomography(layer.width, layer.height, p));
  const points = [p.tl, p.tr, p.br, p.bl],
    left = Math.floor(Math.min(...points.map((v) => v.x))),
    top = Math.floor(Math.min(...points.map((v) => v.y))),
    width = Math.ceil(Math.max(...points.map((v) => v.x))) - left,
    height = Math.ceil(Math.max(...points.map((v) => v.y))) - top;
  const canvas = checkedCanvas(width, height);
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    antialias: false,
  });
  if (!gl) throw Error("此设备不支持透视样机导出（WebGL）");
  const release = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    const sd = dimensions(source);
    if (
      width > gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0] ||
      height > gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1] ||
      sd.width > gl.getParameter(gl.MAX_TEXTURE_SIZE) ||
      sd.height > gl.getParameter(gl.MAX_TEXTURE_SIZE)
    )
      throw Error("Perspective exceeds GPU size limits");
    const v = shader(gl, gl.VERTEX_SHADER, vertex),
      f = shader(gl, gl.FRAGMENT_SHADER, fragment),
      program = gl.createProgram();
    if (!program) throw Error("WebGL program unavailable");
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error("Perspective GPU program failed");
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(gl.getUniformLocation(program, "tex"), 0);
    const u2 = (n: string, x: number, y: number) =>
      gl.uniform2f(gl.getUniformLocation(program, n), x, y);
    const u3 = (n: string, x: number, y: number, z: number) =>
      gl.uniform3f(gl.getUniformLocation(program, n), x, y, z);
    const u4 = (n: string, r: Rect) =>
      gl.uniform4f(gl.getUniformLocation(program, n), r.left, r.top, r.width, r.height);
    u2("rasterSize", width, height);
    u2("offset", left, top);
    u2("localSize", layer.width, layer.height);
    u3("row0", matrix[0], matrix[1], matrix[2]);
    u3("row1", matrix[3], matrix[4], matrix[5]);
    u3("row2", matrix[6], matrix[7], matrix[8]);
    u4("fit", fit);
    u4("clipRect", layer.mask ?? { left: 0, top: 0, width: layer.width, height: layer.height });
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.finish();
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
      throw Error("Perspective GPU rendering failed");
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(v);
    gl.deleteShader(f);
    return { canvas, left, top, release, pixels: width * height };
  } catch (error) {
    release();
    throw error;
  }
}
export async function renderNativeMockupImage(
  composition: NativeMockupComposition,
  raster: Raster,
  quality: number,
  maxSide?: number,
): Promise<Blob> {
  if (typeof document === "undefined" || !Number.isFinite(quality) || quality < 0 || quality > 1)
    throw Error("Invalid mockup quality");
  const scale =
    maxSide === undefined
      ? 1
      : Math.min(1, maxSide / Math.max(composition.width, composition.height));
  const out = checkedCanvas(
      Math.max(1, Math.round(composition.width * scale)),
      Math.max(1, Math.round(composition.height * scale)),
    ),
    ctx = out.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.scale(out.width / composition.width, out.height / composition.height);
  const background = await loadImage(composition.imageUrl, composition.width, composition.height);
  if (composition.backgroundColor) {
    ctx.fillStyle = composition.backgroundColor;
    ctx.fillRect(0, 0, composition.width, composition.height);
  }
  ctx.drawImage(background, 0, 0, composition.width, composition.height);
  const artworks = new Map<number, Source>();
  const images = new Map<string, Source>();
  let pixels = out.width * out.height;
  for (const layer of composition.layers) {
    if (!layer.opacity || layer.visible === false) continue;
    let source: Source;
    if (layer.type === "image") {
      source =
        images.get(layer.imageUrl) ??
        (await loadImage(layer.imageUrl, layer.imageWidth, layer.imageHeight));
      const size = dimensions(source);
      if (size.width !== layer.imageWidth || size.height !== layer.imageHeight)
        throw Error("Overlay image dimensions changed");
      images.set(layer.imageUrl, source);
    } else {
      source = artworks.get(layer.artworkId) ?? (await raster(layer.artworkId));
      artworks.set(layer.artworkId, source);
    }
    const d = dimensions(source),
      fit = mockupRasterFit(d.width, d.height, layer.width, layer.height, layer.type === "image");
    const pos = nativeMockupPlacement(layer);
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.translate(pos.left + layer.width / 2, pos.top + layer.height / 2);
    ctx.rotate((layer.angle * Math.PI) / 180);
    ctx.translate(-layer.width / 2, -layer.height / 2);
    try {
      if (layer.perspective) {
        const projected = warp(layer, source, fit);
        try {
          pixels += projected.pixels;
          if (pixels > MAX_EXPORT_PIXELS) throw Error("Perspective raster budget exceeded");
          ctx.drawImage(projected.canvas, projected.left, projected.top);
        } finally {
          projected.release();
          projected.canvas.width = 0;
          projected.canvas.height = 0;
        }
      } else {
        ctx.beginPath();
        ctx.rect(0, 0, layer.width, layer.height);
        ctx.clip();
        if (layer.mask) {
          ctx.beginPath();
          ctx.rect(layer.mask.left, layer.mask.top, layer.mask.width, layer.mask.height);
          ctx.clip();
        }
        ctx.drawImage(source, fit.left, fit.top, fit.width, fit.height);
      }
    } finally {
      ctx.restore();
    }
  }
  return new Promise((resolve, reject) =>
    out.toBlob(
      (blob) => {
        out.width = 0;
        out.height = 0;
        if (!blob || blob.type !== "image/webp")
          reject(Error("Device cannot encode requested WebP mockup"));
        else resolve(blob);
      },
      "image/webp",
      quality,
    ),
  );
}
