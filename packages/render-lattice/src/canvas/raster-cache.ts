export interface RasterPaintCommand {
  draw(ctx: CanvasRenderingContext2D, time?: number): void;
  animated: boolean;
}

// Limit actual retained device pixels, not a number of layers: a HiDPI
// viewport can require several times more memory than a thumbnail.
const globalBudget = 32_000_000;
const surfaceBudget = 16_000_000;
const layerBudget = 12_000_000;
let retainedPixels = 0;

type Entry = {
  key: string;
  surface?: HTMLCanvasElement;
  pixels: number;
};
const rasterKey = (ctx: CanvasRenderingContext2D) => {
  const m = ctx.getTransform();
  return [
    ctx.canvas.width,
    ctx.canvas.height,
    m.a,
    m.b,
    m.c,
    m.d,
    m.e,
    m.f,
    ctx.imageSmoothingEnabled,
    ctx.imageSmoothingQuality,
  ].join(",");
};
const matches = (ctx: CanvasRenderingContext2D) =>
  ctx.globalAlpha === 1 && ctx.globalCompositeOperation === "source-over" && ctx.filter === "none";

/** A cache for expensive, immutable layer commands within one renderer.
 * Simple or animated layers still paint directly. One initial direct paint
 * avoids allocating surfaces for transient commands during drag/resize. */
export class StaticLayerRasterCache {
  private entries = new Map<RasterPaintCommand, Entry>();
  private pixels = 0;

  private remove(command: RasterPaintCommand) {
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

  retain(commands: ReadonlySet<RasterPaintCommand>) {
    for (const command of this.entries.keys()) {
      if (!commands.has(command)) this.remove(command);
    }
  }

  clear() {
    for (const command of this.entries.keys()) this.remove(command);
  }

  /** Build a static raster offscreen while yielding between its member draws.
   * The previous visible frame is untouched; only a fully completed tile is
   * inserted into the same cache used by synchronous drag frames. */
  async warm(
    ctx: CanvasRenderingContext2D,
    command: RasterPaintCommand,
    build: (scratch: CanvasRenderingContext2D) => Promise<void>,
    current: () => boolean,
  ): Promise<boolean> {
    const { width, height } = ctx.canvas,
      pixels = width * height,
      key = rasterKey(ctx);
    const old = this.entries.get(command);
    if (old?.surface && old.key === key) return true;
    if (!pixels || pixels > layerBudget || !matches(ctx)) return false;
    this.remove(command);
    if (retainedPixels + pixels > globalBudget || this.pixels + pixels > surfaceBudget)
      return false;
    const surface = ctx.canvas.ownerDocument.createElement("canvas");
    surface.width = width;
    surface.height = height;
    const scratch = surface.getContext("2d");
    if (!scratch) {
      surface.width = surface.height = 0;
      return false;
    }
    scratch.setTransform(ctx.getTransform());
    scratch.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    scratch.imageSmoothingQuality = ctx.imageSmoothingQuality;
    try {
      await build(scratch);
      if (
        !current() ||
        retainedPixels + pixels > globalBudget ||
        this.pixels + pixels > surfaceBudget
      ) {
        surface.width = surface.height = 0;
        return false;
      }
      this.entries.set(command, { key, pixels, surface });
      retainedPixels += pixels;
      this.pixels += pixels;
      return true;
    } catch (error) {
      surface.width = surface.height = 0;
      throw error;
    }
  }
  draw(ctx: CanvasRenderingContext2D, command: RasterPaintCommand, eager = false) {
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;
    const pixels = width * height;
    if (!pixels || pixels > layerBudget || !matches(ctx)) {
      this.remove(command);
      command.draw(ctx);
      return;
    }
    const m = ctx.getTransform();
    const key = rasterKey(ctx);
    let entry = this.entries.get(command);
    if (entry?.key !== key) {
      this.remove(command);
      entry = { key, pixels };
      this.entries.set(command, entry);
      if (!eager) {
        command.draw(ctx);
        return;
      }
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

type TranslationEntry = {
  surface: HTMLCanvasElement;
  pixels: number;
  key: string;
  x: number;
  y: number;
  margin: number;
};
/** Cache retained editor content in a screen-resolution viewport tile with
 * overscan. Translation shifts existing pixels; a changed zoom/rotation or
 * movement beyond coverage rerenders the tile at the same DPR. The tile
 * covers the entire displayed viewport plus bleed, never the whole artboard. */
export class TranslationRasterCache {
  private entries = new Map<RasterPaintCommand, TranslationEntry>();
  private pixels = 0;
  private remove(command: RasterPaintCommand) {
    const old = this.entries.get(command);
    if (!old) return;
    this.entries.delete(command);
    this.pixels -= old.pixels;
    retainedPixels -= old.pixels;
    old.surface.width = old.surface.height = 0;
  }
  retain(commands: ReadonlySet<RasterPaintCommand>) {
    for (const command of this.entries.keys()) if (!commands.has(command)) this.remove(command);
  }
  clear() {
    for (const command of this.entries.keys()) this.remove(command);
  }
  draw(ctx: CanvasRenderingContext2D, command: RasterPaintCommand, ratio: number) {
    const { width, height } = ctx.canvas;
    const m = ctx.getTransform();
    if (!width || !height || !matches(ctx)) {
      this.remove(command);
      command.draw(ctx);
      return;
    }
    const key = [
      width,
      height,
      m.a,
      m.b,
      m.c,
      m.d,
      ctx.imageSmoothingEnabled,
      ctx.imageSmoothingQuality,
    ].join(",");
    let entry = this.entries.get(command);
    const canReuse =
      entry?.key === key &&
      Math.abs(m.e - entry.x) <= entry.margin * 0.7 &&
      Math.abs(m.f - entry.y) <= entry.margin * 0.7;
    if (!canReuse) {
      this.remove(command);
      entry = undefined;
      // A practical overscan allows many pointer frames to reuse the exact
      // same high-DPR shader result. Shrink overscan (never pixel density)
      // on large workspaces or if several selected layers share the budget.
      let margin = Math.round(144 * ratio);
      while (
        margin >= Math.round(24 * ratio) &&
        ((width + 2 * margin) * (height + 2 * margin) > layerBudget ||
          retainedPixels + (width + 2 * margin) * (height + 2 * margin) > globalBudget ||
          this.pixels + (width + 2 * margin) * (height + 2 * margin) > surfaceBudget)
      )
        margin = Math.floor(margin / 2);
      if (margin < Math.round(24 * ratio)) {
        command.draw(ctx);
        return;
      }
      const surface = document.createElement("canvas");
      surface.width = width + 2 * margin;
      surface.height = height + 2 * margin;
      const scratch = surface.getContext("2d");
      if (!scratch) {
        surface.width = surface.height = 0;
        command.draw(ctx);
        return;
      }
      scratch.setTransform(m.a, m.b, m.c, m.d, m.e + margin, m.f + margin);
      scratch.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
      scratch.imageSmoothingQuality = ctx.imageSmoothingQuality;
      try {
        command.draw(scratch);
      } catch (error) {
        surface.width = surface.height = 0;
        throw error;
      }
      const pixels = surface.width * surface.height;
      entry = { surface, pixels, key, x: m.e, y: m.f, margin };
      this.entries.set(command, entry);
      this.pixels += pixels;
      retainedPixels += pixels;
    }
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(entry!.surface, m.e - entry!.x - entry!.margin, m.f - entry!.y - entry!.margin);
    ctx.restore();
  }
}
