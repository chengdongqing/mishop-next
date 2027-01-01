import type { LayerPaint } from "./paint";

// Limit actual retained device pixels, not a number of layers: a HiDPI
// viewport can require several times more memory than a thumbnail.
const globalBudget = 16_000_000;
const surfaceBudget = 8_000_000;
const layerBudget = 4_000_000;
let retainedPixels = 0;

type Entry = {
  key: string;
  surface?: HTMLCanvasElement;
  pixels: number;
};
const matches = (ctx: CanvasRenderingContext2D) =>
  ctx.globalAlpha === 1 && ctx.globalCompositeOperation === "source-over" && ctx.filter === "none";

/** A cache for expensive, immutable layer commands within one renderer.
 * Simple or animated layers still paint directly. One initial direct paint
 * avoids allocating surfaces for transient commands during drag/resize. */
export class StaticLayerRasterCache {
  private entries = new Map<LayerPaint, Entry>();
  private pixels = 0;

  private remove(command: LayerPaint) {
    const entry = this.entries.get(command);
    if (!entry) return;
    this.entries.delete(command);
    if (entry.surface) {
      retainedPixels -= entry.pixels;
      this.pixels -= entry.pixels;
      // Release backing storage even if a queued JS closure retains an entry.
      entry.surface.width = entry.surface.height = 0;
    }
  }

  retain(commands: ReadonlySet<LayerPaint>) {
    for (const command of this.entries.keys()) {
      if (!commands.has(command)) this.remove(command);
    }
  }

  clear() {
    for (const command of this.entries.keys()) this.remove(command);
  }

  draw(ctx: CanvasRenderingContext2D, command: LayerPaint) {
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;
    const pixels = width * height;
    if (!pixels || pixels > layerBudget || !matches(ctx)) {
      this.remove(command);
      command.draw(ctx);
      return;
    }
    const m = ctx.getTransform();
    const key = [
      width,
      height,
      m.a,
      m.b,
      m.c,
      m.d,
      m.e,
      m.f,
      ctx.imageSmoothingEnabled,
      ctx.imageSmoothingQuality,
    ].join(",");
    const entry = this.entries.get(command);
    if (entry?.key !== key) {
      this.remove(command);
      this.entries.set(command, { key, pixels });
      command.draw(ctx);
      return;
    }
    if (!entry.surface) {
      // Reject new allocations when full rather than evicting active layers
      // on every animation frame. Invalidation/removal frees their budget.
      if (retainedPixels + pixels > globalBudget || this.pixels + pixels > surfaceBudget) {
        command.draw(ctx);
        return;
      }
      const surface = document.createElement("canvas");
      surface.width = width;
      surface.height = height;
      const scratch = surface.getContext("2d");
      if (!scratch) {
        command.draw(ctx);
        return;
      }
      scratch.setTransform(m);
      scratch.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
      scratch.imageSmoothingQuality = ctx.imageSmoothingQuality;
      try {
        command.draw(scratch);
      } catch (error) {
        surface.width = surface.height = 0;
        throw error;
      }
      retainedPixels += pixels;
      this.pixels += pixels;
      entry.surface = surface;
    }
    // Cache source is rendered in device coordinates on transparent pixels.
    // The original viewport clip remains active and is applied once here.
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(entry.surface, 0, 0);
    ctx.restore();
  }
}
