import { publishFrame, onDemand, hasViewers } from "./frames";
import type { LayerPaint } from "./paint";
import type { NativeScene, SceneLayer } from "./native-scene";
import { StaticLayerRasterCache } from "./raster-cache";

import type { CanvasInteraction } from "./interaction";
import { paintEditorGrid } from "../EditorWorkspace/editor-grid-paint";
import {
  canvasBackingRatio,
  editorViewport,
  interactiveRasterViewport,
} from "./interactive-raster-viewport";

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
  const cache = new WeakMap<SceneLayer, PendingLayer>();
  const rasters = new StaticLayerRasterCache();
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
    queue();
  }
  const unbind = interaction?.bind(canvas);
  if (interaction) interaction.invalidate = invalidate;
  async function paint(time: number) {
    frame = 0;
    if (!visible || controller.signal.aborted || !context) return;
    if (!dirty && time + 0.5 < nextAnimation) {
      queue();
      return;
    }
    busy = true;
    dirty = false;
    let animate = false;
    try {
      const pad = interaction?.padding ?? 0;
      const view = { width: scene.width, height: scene.height, x: 0, y: 0 };
      if (!view.width || !view.height) return;
      const layers = scene.snapshot();
      const pendingLayers = layers.map((layer) => {
        let pending = cache.get(layer);
        if (!pending) {
          const paint = Promise.resolve().then(() => layer.prepare(controller.signal));
          paint.catch((error) => {
            if (!controller.signal.aborted) console.warn("Canvas layer unavailable", error);
          });
          pending = { paint, composited: !!layer.composited };
          cache.set(layer, pending);
        }
        return pending;
      });
      const commands = await Promise.allSettled(pendingLayers.map((layer) => layer.paint));
      if (controller.signal.aborted || !visible) {
        for (const [i, result] of commands.entries())
          if (result.status === "fulfilled") {
            result.value.dispose?.();
            cache.delete(layers[i]);
          }
        return;
      }
      const current = scene.snapshot();
      if (current.length !== layers.length || current.some((layer, i) => layer !== layers[i])) {
        const retained = new Set(current);
        for (const [i, result] of commands.entries())
          if (!retained.has(layers[i]) && result.status === "fulfilled") {
            result.value.dispose?.();
            cache.delete(layers[i]);
          }
        dirty = true;
        return;
      }
      const activeCommands = new Set<LayerPaint>();
      for (const result of commands) {
        if (result.status === "fulfilled" && result.value.dispose) activeCommands.add(result.value);
      }
      retainCommands(activeCommands);
      const full = shared
        ? {
            width: Math.min(1440, scene.width),
            height: (Math.min(1440, scene.width) * scene.height) / scene.width,
          }
        : { width: canvas.clientWidth, height: canvas.clientHeight };
      const box = interaction
        ? interactiveRasterViewport(canvas, interaction)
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
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.resetTransform();
      context.clearRect(0, 0, width, height);
      const scale = (box.width - 2 * pad) / view.width;
      context.scale(width / box.rasterWidth, height / box.rasterHeight);
      context.translate(-box.x, -box.y);
      context.translate(pad, pad);
      context.scale(scale, (box.height - 2 * pad) / view.height);
      context.translate(-view.x, -view.y);
      context.save();
      context.beginPath();
      context.rect(view.x, view.y, view.width, view.height);
      context.clip();
      const activeRasters = new Set<LayerPaint>();
      for (const [index, result] of commands.entries()) {
        if (
          result.status === "fulfilled" &&
          !result.value.animated &&
          pendingLayers[index].composited
        )
          activeRasters.add(result.value);
      }
      // Release changed/removed layers before admitting new raster entries.
      rasters.retain(activeRasters);
      let failed = 0;
      for (const [index, result] of commands.entries()) {
        if (result.status === "rejected") {
          failed++;
          continue;
        }
        const command = result.value;
        if (command.animated) {
          animate = true;
          if (!command.retainedAnimation) cache.delete(layers[index]);
        }
        context.save();
        try {
          if (activeRasters.has(command)) rasters.draw(context, command);
          else command.draw(context, time);
        } catch (error) {
          failed++;
          console.warn("Canvas draw failed", error);
        } finally {
          context.restore();
        }
      }
      if (interaction) drawGuides(context, scene, scale);
      context.restore();
      if (interaction) {
        interaction.scale = scale;
        interaction.order = layers.map((l) => l.id).reverse();
        context.save();
        interaction.draw(context);
        context.restore();
      }
      if (failed) {
        canvas.dataset.failedLayers = String(failed);
        const warning = canvas.dataset.warning;
        if (warning) {
          context.save();
          context.scale(1 / scale, 1 / scale);
          context.font = "12px sans-serif";
          context.fillStyle = "#87370e";
          context.fillRect(
            0,
            0,
            Math.min(view.width * scale, context.measureText(warning).width + 16),
            24,
          );
          context.fillStyle = "white";
          context.fillText(warning, 8, 16, Math.max(1, view.width * scale - 16));
          context.restore();
        }
      } else delete canvas.dataset.failedLayers;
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
      busy = false;
      if (dirty || (animate && (intersecting || hasViewers(canvas.id)))) queue();
    }
  }
  scene.onChange = invalidate;
  const resize = new ResizeObserver(invalidate);
  const host = viewport ? canvas.parentElement : null;
  resize.observe(host ?? canvas);
  if (viewport) {
    resize.observe(viewport);
    viewport.addEventListener("scroll", invalidate, { passive: true });
  }
  const visibility = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    visible = shared || intersecting;
    if (!visible || (shared && !intersecting && !hasViewers(canvas.id))) {
      rasters.clear();
      retainCommands(new Set());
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
    rasters.clear();
    retainCommands(new Set());
    cancelAnimationFrame(frame);
    scene.onChange = () => {};
    resize.disconnect();
    visibility.disconnect();
    viewport?.removeEventListener("scroll", invalidate);
    window.removeEventListener("resize", invalidate);
    publishFrame(canvas.id);
    delete canvas.dataset.ready;
  };
}
