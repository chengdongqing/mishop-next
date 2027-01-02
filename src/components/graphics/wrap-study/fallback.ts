import { wrapU, type WrapRenderer } from "./surface";

export function createWrapFallback(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
): WrapRenderer | undefined {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let print = source;
  return {
    dispose() {},
    updateTexture(next) {
      print = next;
    },
    draw(state) {
      const w = canvas.width,
        h = canvas.height,
        cx = w * 0.5,
        cy = h * 0.5;
      const r = Math.min(h * 0.195, w * 0.33),
        top = cy - h * 0.29,
        bottom = cy + h * 0.29,
        body = bottom - top;
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
      bg.addColorStop(0, "#26333b");
      bg.addColorStop(1, "#10161c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.shadowColor = "#0009";
      ctx.shadowBlur = h * 0.04;
      ctx.shadowOffsetY = h * 0.025;
      ctx.fillStyle = "#788689";
      ctx.beginPath();
      ctx.ellipse(cx, bottom, r, h * 0.036, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#a1aeb2";
      ctx.fillRect(cx - r, top, r * 2, body);
      const py = top + body * 0.09,
        ph = body * 0.82;
      const start = Math.floor(cx - r),
        end = Math.ceil(cx + r);
      for (let x = start; x < end; x++) {
        const nx = Math.max(-1, Math.min(1, (x + 0.5 - cx) / r));
        const u = wrapU(nx, state.rotation, state.curvature);
        const src = Math.min(print.width - 1, Math.max(0, Math.floor(u * print.width)));
        ctx.drawImage(print, src, 0, 1, print.height, x, py, 1.05, ph);
      }
      const shade = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
      [
        [0, "#0006"],
        [0.18, "#0001"],
        [0.34, "#fff3"],
        [0.58, "#fff1"],
        [0.82, "#0005"],
        [1, "#000a"],
      ].forEach(([at, c]) => shade.addColorStop(Number(at), String(c)));
      ctx.fillStyle = shade;
      ctx.fillRect(cx - r, top, r * 2, body);
      ctx.fillStyle = "#aebbc0";
      ctx.beginPath();
      ctx.ellipse(cx, top, r, h * 0.048, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#23313a";
      ctx.beginPath();
      ctx.ellipse(cx, top - h * 0.003, r * 0.88, h * 0.033, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  };
}
