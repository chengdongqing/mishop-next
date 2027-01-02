export type WrapState = { rotation: number; curvature: number };
export const defaultWrap: WrapState = { rotation: 0, curvature: 1 };
export const textureWidth = 1024,
  textureHeight = 512;
const bounded = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, Number.isFinite(n) ? n : 0));
const fract = (n: number) => n - Math.floor(n);

/** Orthographic ray/cylinder intersection: x = sin(theta).
 * At full curvature the visible semicircle occupies half of the 360° print. */
export function wrapU(x: number, rotation: number, curvature: number) {
  const nx = bounded(x, -1, 1);
  const k = bounded(curvature, 0, 1);
  const arc = Math.asin(nx) / (2 * Math.PI);
  return fract(0.5 + (1 - k) * nx * 0.25 + k * arc + rotation / 360);
}

export function wrapUniforms(width: number, height: number, state: WrapState) {
  return new Float32Array([
    Math.max(1, width),
    Math.max(1, height),
    (state.rotation * Math.PI) / 180,
    bounded(state.curvature, 0, 1),
  ]);
}

/** An entirely original print, with a continuous repeatable background. */
export function drawWrapDesign(target: HTMLCanvasElement, image?: HTMLImageElement | ImageBitmap) {
  target.width = textureWidth;
  target.height = textureHeight;
  const ctx = target.getContext("2d");
  if (!ctx) return false;
  const w = target.width,
    h = target.height;
  ctx.fillStyle = "#f0e8d7";
  ctx.fillRect(0, 0, w, h);
  if (image) {
    const width = "naturalWidth" in image ? image.naturalWidth : image.width;
    const height = "naturalHeight" in image ? image.naturalHeight : image.height;
    const scale = Math.min(w / width, h / height);
    const iw = width * scale,
      ih = height * scale;
    ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
    return true;
  }
  ctx.fillStyle = "#183c3e";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#84c0b4";
  ctx.lineWidth = 2;
  for (let offset = -160; offset < w + 160; offset += 64) {
    ctx.beginPath();
    for (let y = 0; y <= h; y += 4) {
      const x = offset + 17 * Math.sin(y * 0.032);
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Central design covers the front hemisphere; rotation reveals the rest.
  ctx.fillStyle = "#e8bd78";
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.47, h * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#173c3c";
  ctx.textAlign = "center";
  ctx.font = "bold 46px sans-serif";
  ctx.fillText("MAKE", w * 0.5, h * 0.45);
  ctx.fillText("IT YOURS", w * 0.5, h * 0.57);
  ctx.font = "20px sans-serif";
  ctx.fillText("CURVE STUDY  /  01", w * 0.5, h * 0.66);
  return true;
}

export type WrapRenderer = {
  updateTexture(source: HTMLCanvasElement): void;
  draw(state: WrapState): void;
  dispose(): void;
};
