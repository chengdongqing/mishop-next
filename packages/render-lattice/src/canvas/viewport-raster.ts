export interface RasterViewportInteraction {
  padding: number;
  viewportOffsetX: number;
  viewportOffsetY: number;
  scale: number;
  setPresentationScale(scale: number, force: boolean): void;
}
const owners = new WeakMap<HTMLCanvasElement, { host: HTMLElement; viewport: HTMLElement }>();
export function bindRasterViewport(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
  viewport: HTMLElement,
) {
  owners.set(canvas, { host, viewport });
}
function rasterHost(canvas: HTMLCanvasElement) {
  return owners.get(canvas)?.host ?? canvas.parentElement;
}

export type RasterViewport = {
  width: number;
  height: number;
  x: number;
  y: number;
  rasterWidth: number;
  rasterHeight: number;
};
export function canvasBackingRatio(width: number, height: number) {
  return Math.min(
    window.devicePixelRatio || 1,
    4096 / Math.max(width, height),
    Math.sqrt(12_000_000 / (width * height)),
  );
}
export function editorViewport(canvas: HTMLCanvasElement) {
  return owners.get(canvas)?.viewport ?? canvas.closest<HTMLElement>("[data-editor-viewport]");
}
/** The document remains at its complete CSS size for scrolling; only the
 * visible canvas backing is windowed when the board substantially exceeds
 * its viewport, even if the entire board technically fits the device budget. Coordinates and zoom always remain in whole-artboard space. */
export function interactiveRasterViewport(
  canvas: HTMLCanvasElement,
  interaction: RasterViewportInteraction,
  apply = true,
): RasterViewport {
  const viewport = editorViewport(canvas),
    host = rasterHost(canvas);
  const pad = interaction.padding;
  if (!viewport || !host) {
    const bounds = canvas.getBoundingClientRect();
    if (apply) interaction.viewportOffsetX = interaction.viewportOffsetY = 0;
    return {
      width: bounds.width,
      height: bounds.height,
      x: 0,
      y: 0,
      rasterWidth: bounds.width,
      rasterHeight: bounds.height,
    };
  }
  const hostBounds = host.getBoundingClientRect(),
    visible = viewport.getBoundingClientRect();
  const width = hostBounds.width + pad * 2,
    height = hostBounds.height + pad * 2;
  const committed = presentations.get(canvas);
  if (committed && viewportCoversScroll(canvas, interaction)) {
    if (apply) applyInteractiveRasterViewport(canvas, interaction, committed.box);
    return committed.box;
  }
  let x = 0,
    y = 0,
    rasterWidth = width,
    rasterHeight = height;
  if (
    width > 0 &&
    height > 0 &&
    (width > viewport.clientWidth + 128 ||
      height > viewport.clientHeight + 128 ||
      canvasBackingRatio(width, height) < (window.devicePixelRatio || 1) - 0.01)
  ) {
    const originX = hostBounds.left - pad,
      originY = hostBounds.top - pad;
    const left = visible.left + viewport.clientLeft,
      top = visible.top + viewport.clientTop;
    // Overscan bounds small scrolls without exposing empty strips, while still
    // keeping a giant zoomed artboard well within the backing-pixel budget.
    // Reuse a larger viewport tile across small scrolls, but do not reduce
    // native device pixel density just to increase overscan.
    let overscan = 192;
    const dpr = window.devicePixelRatio || 1;
    while (overscan > 0 && canvasBackingRatio(
      Math.min(width, viewport.clientWidth + overscan * 2),
      Math.min(height, viewport.clientHeight + overscan * 2),
    ) < dpr - 0.01) overscan = overscan > 24 ? Math.floor(overscan / 2) : 0;
    const startX = Math.max(0, Math.floor(left - originX - overscan));
    const startY = Math.max(0, Math.floor(top - originY - overscan));
    const endX = Math.min(width, Math.ceil(left + viewport.clientWidth - originX + overscan));
    const endY = Math.min(height, Math.ceil(top + viewport.clientHeight - originY + overscan));
    if (endX > startX && endY > startY) {
      x = startX;
      y = startY;
      rasterWidth = endX - startX;
      rasterHeight = endY - startY;
    }
  }
  const box = { width, height, x, y, rasterWidth, rasterHeight };
  if (apply) applyInteractiveRasterViewport(canvas, interaction, box);
  return { width, height, x, y, rasterWidth, rasterHeight };
}

export function applyInteractiveRasterViewport(
  canvas: HTMLCanvasElement,
  interaction: RasterViewportInteraction,
  box: RasterViewport,
) {
  const { width, height, x, y, rasterWidth, rasterHeight } = box,
    pad = interaction.padding;
  const cropped = x !== 0 || y !== 0 || rasterWidth !== width || rasterHeight !== height;
  const assign = (key: "left" | "top" | "width" | "height", value: string) => {
    if (canvas.style[key] !== value) canvas.style[key] = value;
  };
  assign("left", `${x - pad}px`);
  assign("top", `${y - pad}px`);
  assign("width", cropped ? `${rasterWidth}px` : `calc(100% + ${pad * 2}px)`);
  assign("height", cropped ? `${rasterHeight}px` : `calc(100% + ${pad * 2}px)`);
  interaction.viewportOffsetX = x;
  interaction.viewportOffsetY = y;
  if (cropped) canvas.dataset.viewportRaster = "true";
  else delete canvas.dataset.viewportRaster;
}

/** A committed native frame is the zoom-preview source until an exact new
 * viewport frame has finished. Preserve its scene coordinates under CSS
 * scale/scroll, and fill newly revealed regions from one temporary full-scene
 * preview, never a blank backing buffer. */
type Presentation = {
  box: RasterViewport;
  scale: number;
  observedW: number;
  observedH: number;
  holding: boolean;
  holdKey?: string;
  timer?: ReturnType<typeof setTimeout>;
  fallback?: HTMLCanvasElement;
};
const presentations = new WeakMap<HTMLCanvasElement, Presentation>();
const quietMs = 100;
type PreviewPainter = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

function artworkBounds(canvas: HTMLCanvasElement, interaction: RasterViewportInteraction) {
  const host = rasterHost(canvas),
    viewport = editorViewport(canvas);
  if (!host || !viewport) return;
  const bounds = host.getBoundingClientRect();
  return {
    host,
    viewport,
    bounds,
    width: bounds.width,
    height: bounds.height,
    pad: interaction.padding,
  };
}
function removeFallback(p: Presentation) {
  if (!p.fallback) return;
  p.fallback.remove();
  p.fallback.width = p.fallback.height = 0;
  p.fallback = undefined;
}
function ensureFallback(
  canvas: HTMLCanvasElement,
  p: Presentation,
  paint: PreviewPainter | undefined,
  sceneWidth: number,
  sceneHeight: number,
) {
  if (p.fallback || !paint || !(sceneWidth > 0 && sceneHeight > 0)) return;
  const back = document.createElement("canvas");
  // Only this short-lived frame for newly exposed strips is a preview.
  // The old visible high-DPR raster stays on top and the final frame uses
  // the ordinary device-pixel backing ratio.
  back.width = Math.max(
    1,
    Math.round(sceneWidth * Math.min(1, 1024 / Math.max(sceneWidth, sceneHeight))),
  );
  back.height = Math.max(
    1,
    Math.round(sceneHeight * Math.min(1, 1024 / Math.max(sceneWidth, sceneHeight))),
  );
  back.dataset.editorZoomPreview = "";
  back.setAttribute("aria-hidden", "true");
  back.style.cssText =
    "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:block;";
  const ctx = back.getContext("2d");
  if (!ctx) return;
  canvas.parentElement?.insertBefore(back, canvas);
  try {
    paint(ctx, sceneWidth, sceneHeight);
    p.fallback = back;
  } catch (error) {
    back.remove();
    back.width = back.height = 0;
    console.warn("Canvas zoom preview unavailable", error);
  }
}
export function deferViewportZoom(
  canvas: HTMLCanvasElement,
  interaction: RasterViewportInteraction,
  redraw: () => void,
  preview?: PreviewPainter,
): boolean {
  const p = presentations.get(canvas),
    view = artworkBounds(canvas, interaction);
  if (!p || !view || !(view.width > 0 && view.height > 0)) return false;
  const { bounds, viewport, width, height, pad } = view;
  const changed = Math.abs(width - p.observedW) > 0.01 || Math.abs(height - p.observedH) > 0.01;
  if (changed) {
    p.observedW = width;
    p.observedH = height;
    p.holding = true;
    if (p.timer) clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      p.timer = undefined;
      p.holding = false;
      redraw();
    }, quietMs);
  }
  if (!p.holding) return false;
  const oldW = p.box.width - 2 * pad,
    oldH = p.box.height - 2 * pad;
  if (!(oldW > 0 && oldH > 0)) return false;
  const sx = width / oldW,
    sy = height / oldH,
    left = (p.box.x - pad) * sx,
    top = (p.box.y - pad) * sy,
    heldW = p.box.rasterWidth * sx,
    heldH = p.box.rasterHeight * sy;
  canvas.style.left = `${left}px`;
  canvas.style.top = `${top}px`;
  canvas.style.width = `${heldW}px`;
  canvas.style.height = `${heldH}px`;
  interaction.viewportOffsetX = pad + left;
  interaction.viewportOffsetY = pad + top;
  const holdKey = [
    width,
    height,
    bounds.left,
    bounds.top,
    viewport.scrollLeft,
    viewport.scrollTop,
  ].join(",");
  if (p.holdKey !== holdKey) {
    p.holdKey = holdKey;
    interaction.setPresentationScale(p.scale * sx, true);
  }
  const v = viewport.getBoundingClientRect();
  const visibleLeft = Math.max(0, v.left + viewport.clientLeft - bounds.left),
    visibleTop = Math.max(0, v.top + viewport.clientTop - bounds.top),
    visibleRight = Math.min(
      width,
      v.left + viewport.clientLeft + viewport.clientWidth - bounds.left,
    ),
    visibleBottom = Math.min(
      height,
      v.top + viewport.clientTop + viewport.clientHeight - bounds.top,
    );
  if (
    visibleLeft < left - 0.5 ||
    visibleTop < top - 0.5 ||
    visibleRight > left + heldW + 0.5 ||
    visibleBottom > top + heldH + 0.5 ||
    p.fallback
  ) {
    ensureFallback(canvas, p, preview, oldW / p.scale, oldH / p.scale);
    // Full artwork preview is visible only in strips outside the old valid
    // raster. A ring clip prevents doubling semitransparent artwork pixels.
    if (p.fallback) {
      const x0 = Math.max(0, Math.min(width, left)),
        x1 = Math.max(0, Math.min(width, left + heldW)),
        y0 = Math.max(0, Math.min(height, top)),
        y1 = Math.max(0, Math.min(height, top + heldH));
      p.fallback.style.clipPath = `polygon(evenodd,0px 0px,${width}px 0px,${width}px ${height}px,0px ${height}px,0px 0px,${x0}px ${y0}px,${x0}px ${y1}px,${x1}px ${y1}px,${x1}px ${y0}px,${x0}px ${y0}px,0px 0px)`;
    }
  }
  return true;
}
/** Small scrolls naturally move the existing scene tile with the DOM. As
 * long as its overscan covers the new visible rectangle, no raster redraw is
 * necessary. The next tile is prepared before the viewport reaches its edge. */
export function viewportCoversScroll(canvas: HTMLCanvasElement, interaction: RasterViewportInteraction) {
  const p = presentations.get(canvas), view = artworkBounds(canvas, interaction);
  if (!p || p.holding || !view) return false;
  const { box } = p;
  const width = view.width + 2 * view.pad, height = view.height + 2 * view.pad;
  if (Math.abs(width - box.width) > 0.01 || Math.abs(height - box.height) > 0.01) return false;
  const visible = view.viewport.getBoundingClientRect();
  const left = visible.left + view.viewport.clientLeft - view.bounds.left + view.pad;
  const top = visible.top + view.viewport.clientTop - view.bounds.top + view.pad;
  const x0 = Math.max(0, left), y0 = Math.max(0, top);
  const x1 = Math.min(width, left + view.viewport.clientWidth), y1 = Math.min(height, top + view.viewport.clientHeight);
  if (x1 <= x0 || y1 <= y0) return true;
  const right = box.x + box.rasterWidth, bottom = box.y + box.rasterHeight;
  const margin = 32;
  return (box.x <= 0 || x0 >= box.x + margin)
    && (box.y <= 0 || y0 >= box.y + margin)
    && (right >= width - 0.01 || x1 <= right - margin)
    && (bottom >= height - 0.01 || y1 <= bottom - margin);
}

export function needsViewportCommit(canvas: HTMLCanvasElement, box: RasterViewport) {
  const p = presentations.get(canvas);
  return (
    !!p &&
    (!!p.fallback ||
      Math.abs(p.box.width - box.width) > 0.01 ||
      Math.abs(p.box.height - box.height) > 0.01)
  );
}
export function markViewportFrame(
  canvas: HTMLCanvasElement,
  interaction: RasterViewportInteraction,
  box: RasterViewport,
) {
  const old = presentations.get(canvas);
  if (old) {
    if (old.timer) clearTimeout(old.timer);
    removeFallback(old);
  }
  presentations.set(canvas, {
    box,
    scale: interaction.scale,
    observedW: box.width - 2 * interaction.padding,
    observedH: box.height - 2 * interaction.padding,
    holding: false,
  });
}
export function releaseViewportPresentation(canvas: HTMLCanvasElement) {
  const p = presentations.get(canvas);
  if (p) {
    if (p.timer) clearTimeout(p.timer);
    removeFallback(p);
  }
  presentations.delete(canvas);
}
/** A temporary same-DPR staging Canvas inherits the real host theme. The
 * visible old frame remains untouched until the complete next frame commits. */
export function stageViewportFrame(canvas: HTMLCanvasElement, width: number, height: number) {
  const stage = document.createElement("canvas");
  stage.width = width;
  stage.height = height;
  stage.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;";
  stage.setAttribute("aria-hidden", "true");
  canvas.parentElement?.insertBefore(stage, canvas);
  return stage;
}
export function commitViewportFrame(
  canvas: HTMLCanvasElement,
  stage: HTMLCanvasElement,
  interaction: RasterViewportInteraction,
  box: RasterViewport,
) {
  applyInteractiveRasterViewport(canvas, interaction, box);
  if (canvas.width !== stage.width) canvas.width = stage.width;
  if (canvas.height !== stage.height) canvas.height = stage.height;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.resetTransform();
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(stage, 0, 0);
  ctx.restore();
  markViewportFrame(canvas, interaction, box);
}
export function disposeViewportStage(stage: HTMLCanvasElement) {
  stage.remove();
  stage.width = stage.height = 0;
}

export function viewportZoomPreview(canvas: HTMLCanvasElement) {
  return presentations.get(canvas)?.fallback;
}
