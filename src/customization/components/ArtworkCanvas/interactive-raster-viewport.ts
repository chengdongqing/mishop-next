import type { CanvasInteraction } from "./interaction";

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
  return canvas.closest<HTMLElement>("[data-editor-viewport]");
}
/** The document remains at its complete CSS size for scrolling; only the
 * visible canvas backing is windowed when the complete image would hit the
 * raster budget. Coordinates and zoom always remain in whole-artboard space. */
export function interactiveRasterViewport(
  canvas: HTMLCanvasElement,
  interaction: CanvasInteraction,
): RasterViewport {
  const viewport = editorViewport(canvas),
    host = canvas.parentElement;
  const pad = interaction.padding;
  if (!viewport || !host) {
    const bounds = canvas.getBoundingClientRect();
    interaction.viewportOffsetX = interaction.viewportOffsetY = 0;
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
  let x = 0,
    y = 0,
    rasterWidth = width,
    rasterHeight = height;
  if (
    width > 0 &&
    height > 0 &&
    canvasBackingRatio(width, height) < (window.devicePixelRatio || 1) - 0.01
  ) {
    const originX = hostBounds.left - pad,
      originY = hostBounds.top - pad;
    const left = visible.left + viewport.clientLeft,
      top = visible.top + viewport.clientTop;
    // Overscan bounds small scrolls without exposing empty strips, while still
    // keeping a giant zoomed artboard well within the backing-pixel budget.
    const overscan = 64;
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
  return { width, height, x, y, rasterWidth, rasterHeight };
}
