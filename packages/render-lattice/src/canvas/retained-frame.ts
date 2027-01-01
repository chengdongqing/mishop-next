import {
  StaticLayerRasterCache,
  TranslationRasterCache,
  type RasterPaintCommand,
} from "./raster-cache.js";
export interface FrameLayer {
  id: string | number;
  paintKey: object;
  offset?: { x: number; y: number };
  active?: boolean;
}
export interface FrameItem {
  layer: FrameLayer;
  command: RasterPaintCommand;
  composited: boolean;
}
type Item = FrameItem;
type StaticRun = { items: Item[]; command: RasterPaintCommand };
type Plan = {
  item?: Item;
  raster?: RasterPaintCommand;
  moving?: boolean;
  members?: readonly Item[];
};
const samePose = (a: FrameLayer, b: FrameLayer) =>
  (a.offset?.x ?? 0) === (b.offset?.x ?? 0) && (a.offset?.y ?? 0) === (b.offset?.y ?? 0);
export function drawFrameItem(ctx: CanvasRenderingContext2D, item: Item, time?: number) {
  ctx.save();
  try {
    if (item.layer.offset) ctx.translate(item.layer.offset.x, item.layer.offset.y);
    item.command.draw(ctx, time);
  } finally {
    ctx.restore();
  }
}
const drawItem = drawFrameItem;
export class RetainedFrameCompositor {
  private rasters = new StaticLayerRasterCache();
  private movingRasters = new TranslationRasterCache();
  private runs = new Map<string, StaticRun>();
  private previousPoses = new Map<string | number, { key: object; x: number; y: number }>();
  clear() {
    this.rasters.clear();
    this.movingRasters.clear();
    this.runs.clear();
    this.previousPoses.clear();
  }
  private plan(items: readonly Item[], interaction: boolean): Plan[] {
    // Keep the complete painter's order. A contiguous run of unchanged
    // layers is composited into ONE viewport raster, rather than retaining
    // an entire viewport raster per layer and repeatedly missing the budget.
    // Active/actually moving layers use an independent overscan tile at the
    // exact screen resolution. Animated layers are always drawn with time.
    const plan: Plan[] = [];
    const activeRasters = new Set<RasterPaintCommand>();
    const activeTiles = new Set<RasterPaintCommand>();
    const nextRuns = new Map<string, StaticRun>();
    const isMoving = (item: Item) => {
      const layer = item.layer;
      if (!interaction || !layer.offset) return false;
      const prior = this.previousPoses.get(layer.id);
      return (
        layer.active ||
        (prior?.key === layer.paintKey &&
          (prior.x !== layer.offset.x || prior.y !== layer.offset.y))
      );
    };
    const flush = (members: Item[]) => {
      if (!members.length) return;
      if (!members.some((member) => member.composited)) {
        plan.push(...members.map((item) => ({ item })));
        return;
      }
      // Preview/production scenes retain the original per-layer behavior.
      if (!interaction) {
        for (const item of members) {
          if (item.composited && !item.layer.offset) {
            activeRasters.add(item.command);
            plan.push({ raster: item.command });
          } else plan.push({ item });
        }
        return;
      }
      const runId = members.map((member) => member.layer.id).join(",");
      let run = this.runs.get(runId);
      if (
        !run ||
        run.items.length !== members.length ||
        run.items.some(
          (old, i) => old.command !== members[i].command || !samePose(old.layer, members[i].layer),
        )
      ) {
        const snapshot = [...members];
        run = {
          items: snapshot,
          command: {
            animated: false,
            draw(target) {
              for (const item of snapshot) drawItem(target, item);
            },
          },
        };
      }
      nextRuns.set(runId, run);
      activeRasters.add(run.command);
      plan.push({ raster: run.command, members: run.items });
    };
    let run: Item[] = [];
    for (const item of items) {
      const moving = isMoving(item);
      if (item.command.animated || moving) {
        flush(run);
        run = [];
        const tile = !!moving && item.composited && !item.command.animated;
        if (tile) activeTiles.add(item.command);
        plan.push({ item, moving: tile });
      } else run.push(item);
    }
    flush(run);
    this.runs = nextRuns;
    this.previousPoses = new Map(
      items
        .map((item) => item.layer)
        .filter((layer) => !!layer.offset)
        .map((layer) => [
          layer.id,
          { key: layer.paintKey, x: layer.offset!.x, y: layer.offset!.y },
        ]),
    );
    this.rasters.retain(activeRasters);
    this.movingRasters.retain(activeTiles);
    return plan;
  }
  private drawEntry(
    drawing: CanvasRenderingContext2D,
    entry: Plan,
    time: number,
    interaction: boolean,
    ratio: number,
  ) {
    drawing.save();
    try {
      if (entry.raster) this.rasters.draw(drawing, entry.raster, !!interaction);
      else if (entry.item && entry.moving) {
        const { layer, command } = entry.item;
        if (layer.offset) drawing.translate(layer.offset.x, layer.offset.y);
        this.movingRasters.draw(drawing, command, ratio);
      } else if (entry.item) drawItem(drawing, entry.item, time);
    } finally {
      drawing.restore();
    }
  }
  draw(
    drawing: CanvasRenderingContext2D,
    items: readonly Item[],
    time: number,
    interaction: boolean,
    ratio: number,
    onError?: (e: unknown) => void,
  ) {
    for (const entry of this.plan(items, interaction)) {
      try {
        this.drawEntry(drawing, entry, time, interaction, ratio);
      } catch (error) {
        if (onError) onError(error);
        else throw error;
      }
    }
  }
  /** Exact same final pixels/retained static tiles as draw; expensive camera
   * settles can yield to pointer/zoom/UI events between individual members. */
  async drawIncremental(
    drawing: CanvasRenderingContext2D,
    items: readonly Item[],
    time: number,
    ratio: number,
    current: () => boolean,
  ): Promise<boolean> {
    let start = performance.now();
    const checkpoint = async () => {
      if (!current()) return false;
      if (performance.now() - start > 8) {
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        start = performance.now();
      }
      return current();
    };
    for (const entry of this.plan(items, true)) {
      if (!(await checkpoint())) return false;
      if (entry.raster && entry.members) {
        const build = async (scratch: CanvasRenderingContext2D) => {
          for (const member of entry.members!) {
            if (!(await checkpoint())) return;
            drawFrameItem(scratch, member, time);
          }
        };
        const warmed = await this.rasters.warm(drawing, entry.raster, build, current);
        if (!current()) return false;
        if (warmed) this.drawEntry(drawing, entry, time, true, ratio);
        else await build(drawing);
      } else this.drawEntry(drawing, entry, time, true, ratio);
      if (!(await checkpoint())) return false;
    }
    return current();
  }
}
