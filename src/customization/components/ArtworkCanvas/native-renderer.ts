import { publishFrame, onDemand, hasViewers } from "./frames";
import type { LayerPaint } from "./paint";
import type { NativeScene, SceneLayer } from "./native-scene";
import {
  RetainedFrameCompositor,
  drawFrameItem,
  canvasBackingRatio,
  editorViewport,
  interactiveRasterViewport,
  applyInteractiveRasterViewport,
  deferViewportZoom,
  needsViewportCommit,
  markViewportFrame,
  viewportCoversScroll,
  releaseViewportPresentation,
  stageViewportFrame,
  commitViewportFrame,
  disposeViewportStage,
} from "render-lattice/canvas";

import type { CanvasInteraction } from "./interaction";
import { paintEditorGrid } from "../EditorWorkspace/editor-grid-paint";

function drawGuides(ctx: CanvasRenderingContext2D, scene: NativeScene, scale: number) {
  const { width, height } = scene;
  const theme = getComputedStyle(ctx.canvas);
  ctx.lineWidth = 1 / scale;
  if (scene.grid) paintEditorGrid(ctx, width, height, scale);
  ctx.strokeStyle = theme.getPropertyValue("--editor-guide-color").trim() || "#ff4f86";
  for (const guide of scene.guides) {
    ctx.beginPath();
    ctx.moveTo(
      guide.axis === "x" ? guide.position : guide.start,
      guide.axis === "y" ? guide.position : guide.start,
    );
    ctx.lineTo(
      guide.axis === "x" ? guide.position : guide.end,
      guide.axis === "y" ? guide.position : guide.end,
    );
    ctx.stroke();
  }
}

export function mountNativeCanvas(
  canvas: HTMLCanvasElement,
  scene: NativeScene,
  interaction: CanvasInteraction | null,
) {
  const shared = !!canvas.id && !interaction;
  const viewport = interaction ? editorViewport(canvas) : null;
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const controller = new AbortController();
  type PendingLayer = { paint: Promise<LayerPaint>; composited: boolean };
  let cache = new WeakMap<object, PendingLayer>();
  const keyOf = (layer: SceneLayer) => layer.paintKey ?? layer;
  const compositor = new RetainedFrameCompositor();
  type Item = { layer: SceneLayer; command: LayerPaint; composited: boolean };
  const drawItem = (ctx: CanvasRenderingContext2D, item: Item, time?: number) =>
    drawFrameItem(ctx, { ...item, layer: { ...item.layer, paintKey: keyOf(item.layer) } }, time);
  let lastFrameItems: Item[] = [];
  let lastFrameTime = 0;
  const paintZoomPreview = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
    for (const item of lastFrameItems) drawItem(ctx, item, lastFrameTime);
  };
  const holdZoom = () =>
    !!interaction && deferViewportZoom(canvas, interaction, invalidate, paintZoomPreview);
  let liveCommands = new Set<LayerPaint>();
  function retainCommands(next: Set<LayerPaint>) {
    for (const command of liveCommands) {
      if (!next.has(command)) command.dispose?.();
    }
    liveCommands = next;
  }
  let frame = 0,
    busy = false,
    dirty = false,
    visible = true,
    nextAnimation = 0,
    intersecting = true;
  const interval = 1000 / 24;
  const release = shared ? onDemand(canvas.id, invalidate) : undefined;

  function queue() {
    if (visible && !busy && !frame && !controller.signal.aborted)
      frame = requestAnimationFrame(paint);
  }
  function invalidate() {
    dirty = true;
    if (holdZoom()) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    queue();
  }
  const unbind = interaction?.bind(canvas);
  if (interaction) interaction.invalidate = invalidate;
  async function paint(time: number) {
    frame = 0;
    if (!visible || controller.signal.aborted || !context) return;
    if (holdZoom()) {
      dirty = true;
      return;
    }
    if (!dirty && time + 0.5 < nextAnimation) {
      queue();
      return;
    }
    busy = true;
    dirty = false;
    let animate = false;
    let stage: HTMLCanvasElement | undefined;
    try {
      const pad = interaction?.padding ?? 0;
      const view = { width: scene.width, height: scene.height, x: 0, y: 0 };
      if (!view.width || !view.height) return;
      let layers = scene.snapshot();
      const pendingLayers = layers.map((layer) => {
        const key = keyOf(layer);
        let pending = cache.get(key);
        if (!pending) {
          const paint = Promise.resolve().then(() => layer.prepare(controller.signal));
          paint.catch((error) => {
            if (!controller.signal.aborted) console.warn("Canvas layer unavailable", error);
          });
          pending = { paint, composited: !!layer.composited };
          cache.set(key, pending);
        }
        return pending;
      });
      const commands = await Promise.allSettled(pendingLayers.map((layer) => layer.paint));
      if (controller.signal.aborted || !visible) {
        for (const [i, result] of commands.entries())
          if (result.status === "fulfilled") {
            result.value.dispose?.();
            cache.delete(keyOf(layers[i]));
          }
        return;
      }
      const current = scene.snapshot();
      if (
        current.length !== layers.length ||
        current.some((layer, i) => keyOf(layer) !== keyOf(layers[i]))
      ) {
        const retained = new Set(current.map(keyOf));
        for (const [i, result] of commands.entries())
          if (!retained.has(keyOf(layers[i])) && result.status === "fulfilled") {
            result.value.dispose?.();
            cache.delete(keyOf(layers[i]));
          }
        dirty = true;
        return;
      }
      // An async decode may overlap several pointer events. If only placement
      // changed, paint the latest placement with the retained command.
      layers = current;
      const activeCommands = new Set<LayerPaint>();
      for (const result of commands) {
        if (result.status === "fulfilled" && result.value.dispose) activeCommands.add(result.value);
      }
      retainCommands(activeCommands);
      if (holdZoom()) {
        dirty = true;
        return;
      }
      const full = shared
        ? {
            width: Math.min(1440, scene.width),
            height: (Math.min(1440, scene.width) * scene.height) / scene.width,
          }
        : { width: canvas.clientWidth, height: canvas.clientHeight };
      const box = interaction
        ? interactiveRasterViewport(canvas, interaction, false)
        : { ...full, x: 0, y: 0, rasterWidth: full.width, rasterHeight: full.height };
      if (
        box.width <= 2 * pad ||
        box.height <= 2 * pad ||
        !(box.rasterWidth > 0 && box.rasterHeight > 0)
      )
        return;
      const ratio = canvasBackingRatio(box.rasterWidth, box.rasterHeight);
      const width = Math.max(1, Math.round(box.rasterWidth * ratio)),
        height = Math.max(1, Math.round(box.rasterHeight * ratio));
      if (interaction && needsViewportCommit(canvas, box))
        stage = stageViewportFrame(canvas, width, height);
      else if (interaction) applyInteractiveRasterViewport(canvas, interaction, box);
      const drawing = stage ? stage.getContext("2d")! : context;
      const target = stage ?? canvas;
      if (target.width !== width) target.width = width;
      if (target.height !== height) target.height = height;
      drawing.resetTransform();
      drawing.imageSmoothingEnabled = true;
      drawing.imageSmoothingQuality = "high";
      drawing.clearRect(0, 0, width, height);
      const scale = (box.width - 2 * pad) / view.width;
      drawing.scale(width / box.rasterWidth, height / box.rasterHeight);
      drawing.translate(-box.x, -box.y);
      drawing.translate(pad, pad);
      drawing.scale(scale, (box.height - 2 * pad) / view.height);
      drawing.translate(-view.x, -view.y);
      drawing.save();
      drawing.beginPath();
      drawing.rect(view.x, view.y, view.width, view.height);
      drawing.clip();
      let failed = 0;
      const items: Item[] = [];
      for (const [index, result] of commands.entries()) {
        if (result.status === "rejected") {
          failed++;
          continue;
        }
        const command = result.value;
        if (command.animated) {
          animate = true;
          if (!command.retainedAnimation) cache.delete(keyOf(layers[index]));
        }
        items.push({ layer: layers[index], command, composited: pendingLayers[index].composited });
      }

      compositor.draw(
        drawing,
        items.map((item) => ({ ...item, layer: { ...item.layer, paintKey: keyOf(item.layer) } })),
        time,
        !!interaction,
        ratio,
        (error) => {
          failed++;
          console.warn("Canvas draw failed", error);
        },
      );
      if (interaction) drawGuides(drawing, scene, scale);
      drawing.restore();
      if (interaction) {
        interaction.scale = scale;
        interaction.order = layers.map((l) => l.id).reverse();
        drawing.save();
        interaction.drawInline(drawing);
        drawing.restore();
      }
      if (failed) {
        canvas.dataset.failedLayers = String(failed);
        const warning = canvas.dataset.warning;
        if (warning) {
          drawing.save();
          drawing.scale(1 / scale, 1 / scale);
          drawing.font = "12px sans-serif";
          drawing.fillStyle = "#87370e";
          drawing.fillRect(
            0,
            0,
            Math.min(view.width * scale, drawing.measureText(warning).width + 16),
            24,
          );
          drawing.fillStyle = "white";
          drawing.fillText(warning, 8, 16, Math.max(1, view.width * scale - 16));
          drawing.restore();
        }
      } else delete canvas.dataset.failedLayers;
      if (interaction) {
        if (stage) commitViewportFrame(canvas, stage, interaction, box);
        else markViewportFrame(canvas, interaction, box);
      }
      lastFrameItems = items;
      lastFrameTime = time;
      // Carry the fractional interval across display refreshes (e.g. 24 on 60 Hz).
      nextAnimation =
        nextAnimation > time - interval && nextAnimation <= time + 0.5
          ? nextAnimation + interval
          : time + interval;
      if (!canvas.dataset.ready) canvas.dataset.ready = "true";
      publishFrame(canvas.id);
    } catch (error) {
      if (!controller.signal.aborted) {
        delete canvas.dataset.ready;
        animate = false;
        console.warn("Canvas frame failed", error);
      }
    } finally {
      if (stage) disposeViewportStage(stage);
      busy = false;
      if (dirty || (animate && (intersecting || hasViewers(canvas.id)))) queue();
    }
  }
  scene.onChange = invalidate;
  const resize = new ResizeObserver(invalidate);
  const host = viewport ? canvas.parentElement : null;
  resize.observe(host ?? canvas);
  const onScroll = () => {
    if (!interaction || !viewportCoversScroll(canvas, interaction)) invalidate();
  };
  if (viewport) {
    resize.observe(viewport);
    viewport.addEventListener("scroll", onScroll, { passive: true });
  }
  const visibility = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    visible = shared || intersecting;
    if (!visible || (shared && !intersecting && !hasViewers(canvas.id))) {
      releaseViewportPresentation(canvas);
      lastFrameItems = [];
      compositor.clear();
      retainCommands(new Set());
      // Prepared library commands are explicitly disposed; do not revive them
      // from the old per-snapshot promise cache after visibility changes.
      cache = new WeakMap();
    }
    if (visible) invalidate();
  });
  visibility.observe(host ?? canvas);
  window.addEventListener("resize", invalidate);
  invalidate();
  return () => {
    unbind?.();
    release?.();
    controller.abort();
    releaseViewportPresentation(canvas);
    lastFrameItems = [];
    compositor.clear();
    retainCommands(new Set());
    scene.disposeEngine();
    cancelAnimationFrame(frame);
    scene.onChange = () => {};
    resize.disconnect();
    visibility.disconnect();
    viewport?.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", invalidate);
    publishFrame(canvas.id);
    delete canvas.dataset.ready;
  };
}
