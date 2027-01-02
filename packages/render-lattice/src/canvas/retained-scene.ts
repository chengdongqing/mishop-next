import type { RenderRequest } from "../core/renderer.js";
import type { Layer } from "../core/scene.js";
import { layerBounds } from "../core/interaction.js";
import type { CanvasRenderer, PreparedLayer } from "./renderer.js";
import { RetainedFrameCompositor, drawFrameItem, type FrameItem } from "./retained-frame.js";
import {
  applyInteractiveRasterViewport,
  bindRasterViewport,
  canvasBackingRatio,
  commitViewportFrame,
  deferViewportZoom,
  disposeViewportStage,
  interactiveRasterViewport,
  markViewportFrame,
  needsViewportCommit,
  releaseViewportPresentation,
  stageViewportFrame,
  type RasterViewportInteraction,
} from "./viewport-raster.js";

type Entry = { key: string; command: PreparedLayer; identity: object };
/** Interactive retained scene for a DOM viewport. Hosts provide scene snapshots, selection and a redraw callback; capture remains independent. */
export class RetainedCanvasScene {
  private entries = new Map<string, Entry>();
  private compositor = new RetainedFrameCompositor();
  private latest:
    | { items: FrameItem[]; request: RenderRequest; assetRevision?: string | number }
    | undefined;
  private disposed = false;
  private provider: unknown;
  private fullPreview?: { sceneKey: string; documentId?: string; canvas: HTMLCanvasElement };
  private previewTimer?: ReturnType<typeof setTimeout>;
  private retired = new Set<PreparedLayer>();
  private fonts: unknown;
  private interaction: RasterViewportInteraction;
  constructor(
    private renderer: CanvasRenderer,
    private canvas: HTMLCanvasElement,
    host: HTMLElement,
    viewport: HTMLElement,
    private invalidate: () => void,
    onScale?: () => void,
  ) {
    bindRasterViewport(canvas, host, viewport);
    this.interaction = {
      padding: 0,
      viewportOffsetX: 0,
      viewportOffsetY: 0,
      scale: 1,
      setPresentationScale: (scale) => {
        this.interaction.scale = scale;
        onScale?.();
      },
    };
  }
  private preview = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    if (!this.latest) return;
    const cached = this.fullPreview;
    if (
      cached?.sceneKey === JSON.stringify([this.latest.request.scene, this.latest.assetRevision])
    ) {
      ctx.drawImage(cached.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
      return;
    }
    ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
    this.paint(ctx, this.latest.items, this.latest.request, false, 1);
  };
  holdZoom() {
    return deferViewportZoom(this.canvas, this.interaction, this.invalidate, this.preview);
  }
  private paint(
    ctx: CanvasRenderingContext2D,
    items: FrameItem[],
    request: RenderRequest,
    retain: boolean,
    ratio: number,
  ) {
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(0, 0, request.scene.width, request.scene.height);
      ctx.clip();
      if (request.scene.background) {
        ctx.fillStyle = request.scene.background;
        ctx.fillRect(0, 0, request.scene.width, request.scene.height);
      }
      if (retain)
        this.compositor.draw(ctx, items, request.time ?? 0, true, ratio, (e) => {
          throw e;
        });
      else for (const item of items) drawFrameItem(ctx, item, request.time);
    } finally {
      ctx.restore();
    }
  }
  async render(
    request: RenderRequest,
    selectedIds: ReadonlySet<string> = new Set(),
    assetRevision?: string | number,
  ) {
    if (this.disposed || this.holdZoom()) return false;
    if (this.provider !== request.assets || this.fonts !== request.fonts) {
      this.clear();
      this.provider = request.assets;
      this.fonts = request.fonts;
    }
    const next = new Map<string, Entry>(),
      items: FrameItem[] = [];
    try {
      for (const layer of request.scene.layers) {
        if (layer.visible === false || layer.opacity === 0) continue;
        const local = { ...layer, x: 0, y: 0 } as Layer;
        const key = JSON.stringify([local, request.scene.lighting, assetRevision]);
        let entry = this.entries.get(layer.id);
        if (entry?.key !== key)
          entry = { key, identity: {}, command: await this.renderer.prepareLayer(local, request) };
        next.set(layer.id, entry);
        items.push({
          layer: {
            id: layer.id,
            paintKey: entry.identity,
            offset: { x: layer.x, y: layer.y },
            active: selectedIds.has(layer.id),
          },
          command: entry.command,
          composited:
            layer.type === "image" ||
            layer.type === "group" ||
            !!layer.shadow ||
            layer.type === "text",
        });
      }
      if (this.disposed) {
        for (const e of next.values()) e.command.dispose();
        return false;
      }
      for (const [id, e] of this.entries) if (next.get(id) !== e) this.retired.add(e.command);
      this.entries = next;
      if (this.holdZoom()) return false;
      const box = interactiveRasterViewport(this.canvas, this.interaction, false);
      if (!(box.width > 0 && box.height > 0 && box.rasterWidth > 0 && box.rasterHeight > 0))
        return false;
      const ratio = canvasBackingRatio(box.rasterWidth, box.rasterHeight),
        w = Math.max(1, Math.round(box.rasterWidth * ratio)),
        h = Math.max(1, Math.round(box.rasterHeight * ratio));
      const stage = needsViewportCommit(this.canvas, box)
        ? stageViewportFrame(this.canvas, w, h)
        : undefined;
      const target = stage ?? this.canvas;
      try {
        if (!stage) applyInteractiveRasterViewport(this.canvas, this.interaction, box);
        if (target.width !== w) target.width = w;
        if (target.height !== h) target.height = h;
        const ctx = target.getContext("2d")!;
        ctx.resetTransform();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.clearRect(0, 0, w, h);
        ctx.scale(w / box.rasterWidth, h / box.rasterHeight);
        ctx.translate(-box.x, -box.y);
        ctx.scale(box.width / request.scene.width, box.height / request.scene.height);
        // A material's local stroke can extend beyond its text box, so skip
        // only bounded auto-fit text, and allow conservative effect bleed
        // and the entire 144-CSS-pixel movement tile overscan.
        const scale = box.width / request.scene.width,
          pad = 144 / scale;
        const left = box.x / scale - pad,
          top = box.y / scale - pad;
        const right = (box.x + box.rasterWidth) / scale + pad,
          bottom = (box.y + box.rasterHeight) / scale + pad;
        const authored = new Map(request.scene.layers.map((l) => [l.id, l]));
        const visibleItems = items.filter((item) => {
          const l = authored.get(String(item.layer.id));
          if (
            !l ||
            item.layer.active ||
            l.type !== "text" ||
            !l.autoFit ||
            l.placement ||
            l.curve ||
            l.inkTransform ||
            l.neon ||
            l.shadow ||
            l.perspective
          )
            return true;
          const b = layerBounds(l),
            bleed =
              Math.max(16, l.strokeWidth ?? 0, (l.fontSize ?? 16) * 0.4) *
              Math.max(Math.abs(l.scaleX ?? 1), Math.abs(l.scaleY ?? 1));
          return (
            b.left + b.width + bleed >= left &&
            b.left - bleed <= right &&
            b.top + b.height + bleed >= top &&
            b.top - bleed <= bottom
          );
        });
        if (stage) {
          const current = () => {
            if (this.disposed || this.holdZoom()) return false;
            const next = interactiveRasterViewport(this.canvas, this.interaction, false);
            return [
              next.width - box.width,
              next.height - box.height,
              next.x - box.x,
              next.y - box.y,
              next.rasterWidth - box.rasterWidth,
              next.rasterHeight - box.rasterHeight,
            ].every((n) => Math.abs(n) < 0.01);
          };
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, request.scene.width, request.scene.height);
          ctx.clip();
          if (request.scene.background) {
            ctx.fillStyle = request.scene.background;
            ctx.fillRect(0, 0, request.scene.width, request.scene.height);
          }
          try {
            if (
              !(await this.compositor.drawIncremental(
                ctx,
                visibleItems,
                request.time ?? 0,
                ratio,
                current,
              ))
            ) {
              this.invalidate();
              return false;
            }
          } finally {
            ctx.restore();
          }
        } else this.paint(ctx, visibleItems, request, true, ratio);
        this.interaction.scale = scale;
        if (stage) commitViewportFrame(this.canvas, stage, this.interaction, box);
        else markViewportFrame(this.canvas, this.interaction, box);
        this.latest = { items, request, assetRevision };
        // A whole-artboard committed frame is a zero-shader-cost fallback
        // for any subsequent zoom gesture on the same scene (including undo).
        if (this.previewTimer) {
          clearTimeout(this.previewTimer);
          this.previewTimer = undefined;
        }
        if (
          box.x === 0 &&
          box.y === 0 &&
          box.rasterWidth === box.width &&
          box.rasterHeight === box.height
        ) {
          const sceneKey = JSON.stringify([request.scene, assetRevision]),
            documentId = request.scene.id;
          if (this.fullPreview?.sceneKey !== sceneKey) {
            const remember = () => {
              this.previewTimer = undefined;
              if (this.disposed || this.latest?.request !== request) return;
              if (this.fullPreview)
                this.fullPreview.canvas.width = this.fullPreview.canvas.height = 0;
              const preview = this.canvas.ownerDocument.createElement("canvas"),
                r = Math.min(1, 1024 / Math.max(request.scene.width, request.scene.height));
              preview.width = Math.max(1, Math.round(request.scene.width * r));
              preview.height = Math.max(1, Math.round(request.scene.height * r));
              preview.getContext("2d")!.drawImage(this.canvas, 0, 0, preview.width, preview.height);
              this.fullPreview = { sceneKey, documentId, canvas: preview };
            };
            if (!this.fullPreview || this.fullPreview.documentId !== documentId) remember();
            else this.previewTimer = setTimeout(remember, 150);
          }
        }
        for (const cmd of this.retired) cmd.dispose();
        this.retired.clear();
        this.renderer.recordEffects(
          this.canvas,
          items.map((i) => i.command as PreparedLayer),
        );
        return true;
      } finally {
        if (stage) disposeViewportStage(stage);
      }
    } catch (error) {
      for (const [id, e] of next) if (this.entries.get(id) !== e) e.command.dispose();
      throw error;
    }
  }
  clear() {
    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = undefined;
    for (const e of this.entries.values()) e.command.dispose();
    for (const cmd of this.retired) cmd.dispose();
    this.retired.clear();
    this.entries.clear();
    this.compositor.clear();
    this.latest = undefined;
    if (this.fullPreview) {
      this.fullPreview.canvas.width = this.fullPreview.canvas.height = 0;
      this.fullPreview = undefined;
    }
  }
  dispose() {
    this.disposed = true;
    this.clear();
    releaseViewportPresentation(this.canvas);
  }
}
