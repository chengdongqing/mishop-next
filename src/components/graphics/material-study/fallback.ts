import { type MaterialRenderer } from "./surface";

/** Lightweight procedural grain is generated once; each interaction only
 * redraws a few gradients and a cached texture. No image downloads. */
export function createMaterialFallback(canvas: HTMLCanvasElement): MaterialRenderer | undefined {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const grain = document.createElement("canvas");
  grain.width = 256;
  grain.height = 256;
  const gc = grain.getContext("2d");
  if (gc) {
    let seed = 1731;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const image = gc.createImageData(grain.width, grain.height);
    for (let y = 0; y < grain.height; y++) {
      const line = rand();
      for (let x = 0; x < grain.width; x++) {
        const i = (y * grain.width + x) * 4;
        const value = Math.round(105 + line * 45 + rand() * 35);
        image.data.set([value, value, value, 255], i);
      }
    }
    gc.putImageData(image, 0, 0);
  }
  return {
    dispose() {
      grain.width = grain.height = 0;
    },
    draw(finish, light) {
      const { width: w, height: h } = canvas;
      const background = ctx.createRadialGradient(
        w / 2,
        h / 2,
        0,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.72,
      );
      background.addColorStop(0, "#182230");
      background.addColorStop(1, "#0b111b");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      const cw = Math.min(w * 0.8, h * 1.16),
        ch = h * 0.67,
        x = (w - cw) / 2,
        y = (h - ch) / 2;
      const radius = Math.min(h * 0.09, cw * 0.15);
      ctx.save();
      ctx.shadowColor = "#000b";
      ctx.shadowBlur = h * 0.055;
      ctx.shadowOffsetY = h * 0.025;
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, radius);
      ctx.fillStyle = "#546476";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.clip();
      const shift = light.x * 0.24 + light.y * 0.1;
      const gradient = ctx.createLinearGradient(
        x + cw * shift,
        y,
        x + cw * (1 + shift),
        y + ch * 0.38,
      );
      const palette =
        finish === "titanium"
          ? ["#252a30", "#6e7581", "#a4abb4", "#424851", "#222a34"]
          : finish === "holographic"
            ? ["#6b86bd", "#9dcee0", "#f0d6f6", "#c4a5d7", "#83cabf"]
            : ["#6f8294", "#bdcbd5", "#f0f6fa", "#92a3b4", "#687a8b"];
      palette.forEach((color, i) => gradient.addColorStop(i / (palette.length - 1), color));
      ctx.fillStyle = gradient;
      ctx.fillRect(x, y, cw, ch);
      const texture = ctx.createPattern(grain, "repeat");
      if (texture) {
        ctx.globalAlpha = 0.21;
        ctx.globalCompositeOperation = "soft-light";
        ctx.fillStyle = texture;
        ctx.fillRect(x, y, cw, ch);
      }
      ctx.restore();
      ctx.strokeStyle = "#a4b5c777";
      ctx.lineWidth = Math.max(1, h * 0.005);
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, radius);
      ctx.stroke();
    },
  };
}
