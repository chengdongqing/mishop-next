import {
  imagePlacement,
  canvasBackingRatio,
  editorViewport,
  interactiveRasterViewport,
  applyInteractiveRasterViewport,
  deferViewportZoom,
  needsViewportCommit,
  markViewportFrame,
  viewportCoversScroll,
  stageViewportFrame,
  commitViewportFrame,
  disposeViewportStage,
} from "render-lattice/canvas";
import type { CanvasInteraction } from "./interaction";

// A reference reads the most recent frame directly, without a copy or a data URL.
const subscribers = new Map<string, Set<() => void>>();
const demand = new Map<string, () => void>();
const revisions = new WeakMap<HTMLCanvasElement, number>();
export const artworkFrameRevision = (canvas: HTMLCanvasElement) => revisions.get(canvas) ?? 0;
export function onDemand(id: string, wake: () => void) {
  demand.set(id, wake);
  return () => {
    if (demand.get(id) === wake) demand.delete(id);
  };
}
export function hasViewers(id: string) {
  return subscribers.has(id);
}
export function publishFrame(id: string) {
  if (!id) return;
  const source = typeof document !== "undefined" ? document.getElementById(id) : null;
  if (typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement)
    revisions.set(source, artworkFrameRevision(source) + 1);
  subscribers.get(id)?.forEach((notify) => notify());
}
export function subscribeFrame(id: string, notify: () => void) {
  const listeners = subscribers.get(id) ?? new Set();
  subscribers.set(id, listeners);
  listeners.add(notify);
  if (listeners.size === 1) demand.get(id)?.();
  return () => {
    listeners.delete(notify);
    if (!listeners.size) subscribers.delete(id);
  };
}
export function drawArtwork(ctx: CanvasRenderingContext2D, id: string, w: number, h: number) {
  const source = document.getElementById(id);
  if (!(source instanceof HTMLCanvasElement) || !source.dataset.ready) return;
  if (!(w > 0 && h > 0 && source.width > 0 && source.height > 0)) return;
  const { destination } = imagePlacement(
    { width: source.width, height: source.height },
    { width: w, height: h },
    "contain",
  );
  ctx.drawImage(source, destination.left, destination.top, destination.width, destination.height);
}

/** Shared single-frame raster sizing; interactive model rendering uses the
 * identical viewport translation for source updates and pointer redraws. */
export function paintCanvasFrame(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  interaction?: CanvasInteraction,
  preview?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
) {
  if (
    interaction &&
    deferViewportZoom(
      canvas,
      interaction,
      () => paintCanvasFrame(canvas, ctx, paint, interaction, preview),
      preview,
    )
  )
    return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const box = interaction
    ? interactiveRasterViewport(canvas, interaction, false)
    : { width: w, height: h, x: 0, y: 0, rasterWidth: w, rasterHeight: h };
  if (!(box.rasterWidth > 0 && box.rasterHeight > 0)) return;
  const ratio = canvasBackingRatio(box.rasterWidth, box.rasterHeight);
  const width = Math.max(1, Math.round(box.rasterWidth * ratio)),
    height = Math.max(1, Math.round(box.rasterHeight * ratio));
  const stage =
    interaction && needsViewportCommit(canvas, box)
      ? stageViewportFrame(canvas, width, height)
      : undefined;
  if (interaction && !stage) applyInteractiveRasterViewport(canvas, interaction, box);
  const target = stage ?? canvas,
    drawing = stage ? stage.getContext("2d")! : ctx;
  if (target.width !== width) target.width = width;
  if (target.height !== height) target.height = height;
  drawing.resetTransform();
  drawing.imageSmoothingEnabled = true;
  drawing.imageSmoothingQuality = "high";
  drawing.clearRect(0, 0, width, height);
  try {
    drawing.save();
    try {
      drawing.scale(width / box.rasterWidth, height / box.rasterHeight);
      drawing.translate(-box.x, -box.y);
      paint(drawing, box.width, box.height);
    } finally {
      drawing.restore();
    }
    if (interaction) {
      if (stage) commitViewportFrame(canvas, stage, interaction, box);
      else markViewportFrame(canvas, interaction, box);
    }
  } finally {
    if (stage) disposeViewportStage(stage);
  }
}

export function watchFrames(
  canvas: HTMLCanvasElement,
  ids: string[],
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  interaction?: CanvasInteraction,
  preview?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const viewport = interaction ? editorViewport(canvas) : null;
  const host = viewport ? canvas.parentElement : null;
  let frame = 0,
    visible = false;
  function schedule() {
    if (!visible || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!visible || !ctx) return;
      paintCanvasFrame(canvas, ctx, paint, interaction, preview);
    });
  }
  let stop: Array<() => void> = [];
  const observer = new IntersectionObserver(([entry]) => {
    if (visible === entry.isIntersecting) return;
    visible = entry.isIntersecting;
    stop.forEach((fn) => fn());
    stop = visible ? [...new Set(ids)].map((id) => subscribeFrame(id, schedule)) : [];
    schedule();
  });
  observer.observe(host ?? canvas);
  const resize = new ResizeObserver(schedule);
  resize.observe(host ?? canvas);
  const onScroll = () => {
    if (!interaction || !viewportCoversScroll(canvas, interaction)) schedule();
  };
  if (viewport) {
    resize.observe(viewport);
    viewport.addEventListener("scroll", onScroll, { passive: true });
  }
  return () => {
    observer.disconnect();
    resize.disconnect();
    viewport?.removeEventListener("scroll", onScroll);
    stop.forEach((fn) => fn());
    cancelAnimationFrame(frame);
  };
}
