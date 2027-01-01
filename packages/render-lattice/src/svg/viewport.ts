/** A native vector viewport window. The document remains at its full layout
 * size outside this SVG. Only the viewport-size SVG rendering surface is
 * allocated, using exact scene coordinates and complete native vector nodes.
 * No rasterization, DPR cap or quality downgrade is involved. */
export interface SvgViewportWindow {
  left: number;
  top: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
}
const windows = new WeakMap<
  SVGSVGElement,
  {
    boardWidth: number;
    boardHeight: number;
    logicalWidth: number;
    logicalHeight: number;
    box: SvgViewportWindow;
  }
>();
const pendingZooms = new WeakMap<SVGSVGElement, { timer: ReturnType<typeof setTimeout>; width: number; height: number }>();
const set = (node: Element, key: string, value: string) => {
  if (node.getAttribute(key) !== value) node.setAttribute(key, value);
};
export function fitSvgViewport(
  svg: SVGSVGElement,
  board: HTMLElement,
  viewport: HTMLElement,
  logicalWidth: number,
  logicalHeight: number,
  exact = false,
): SvgViewportWindow | undefined {
  const bounds = board.getBoundingClientRect(),
    view = viewport.getBoundingClientRect();
  if (
    ![
      bounds.width,
      bounds.height,
      logicalWidth,
      logicalHeight,
      viewport.clientWidth,
      viewport.clientHeight,
    ].every((n) => Number.isFinite(n) && n > 0)
  )
    return;
  const scaleX = bounds.width / logicalWidth,
    scaleY = bounds.height / logicalHeight;
  const left = Math.max(0, view.left + viewport.clientLeft - bounds.left);
  const top = Math.max(0, view.top + viewport.clientTop - bounds.top);
  const right = Math.min(
    bounds.width,
    view.left + viewport.clientLeft + viewport.clientWidth - bounds.left,
  );
  const bottom = Math.min(
    bounds.height,
    view.top + viewport.clientTop + viewport.clientHeight - bounds.top,
  );
  const previous = windows.get(svg);
  // During a continuous zoom-in, keep the already-painted vector surface
  // when its logical extent completely covers the new view. CSS transforms
  // do not re-run the material filter every wheel sample; settle to exact
  // viewport resolution after the gesture. Zoom-out/newly exposed pixels
  // take the exact path immediately, so no holes or stale imagery appear.
  const pending = pendingZooms.get(svg);
  if (!exact && previous && previous.logicalWidth === logicalWidth &&
      previous.logicalHeight === logicalHeight &&
      (previous.boardWidth !== bounds.width || previous.boardHeight !== bounds.height)) {
    const sx = scaleX / previous.box.scaleX, sy = scaleY / previous.box.scaleY;
    const old = previous.box, x = old.left * sx, y = old.top * sy;
    if (left >= x - 0.01 && top >= y - 0.01 &&
        right <= x + old.width * sx + 0.01 && bottom <= y + old.height * sy + 0.01 &&
        right > left && bottom > top) {
      svg.style.transformOrigin = "0 0";
      svg.style.willChange = "transform";
      const transform = `translate(${x-old.left}px,${y-old.top}px) scale(${sx},${sy})`;
      if (svg.style.transform !== transform) svg.style.transform = transform;
      if (!pending || pending.width !== bounds.width || pending.height !== bounds.height) {
        if (pending) clearTimeout(pending.timer);
        const timer = setTimeout(() => {
          pendingZooms.delete(svg);
          if (svg.isConnected) fitSvgViewport(svg, board, viewport, logicalWidth, logicalHeight, true);
        }, 100);
        pendingZooms.set(svg, {timer,width:bounds.width,height:bounds.height});
      }
      return {left:x,top:y,width:old.width*sx,height:old.height*sy,scaleX,scaleY};
    }
  }
  if (pending) clearTimeout(pending.timer);
  pendingZooms.delete(svg);
  svg.style.removeProperty("transform");
  svg.style.removeProperty("transform-origin");
  svg.style.removeProperty("will-change");
  // Keep an existing overscanned window while it still fully contains the
  // visible area; ordinary small scrolls do not resize or repaint the SVG.
  let box: SvgViewportWindow;
  if (
    previous &&
    previous.boardWidth === bounds.width &&
    previous.boardHeight === bounds.height &&
    previous.logicalWidth === logicalWidth &&
    previous.logicalHeight === logicalHeight &&
    left >= previous.box.left &&
    top >= previous.box.top &&
    right <= previous.box.left + previous.box.width &&
    bottom <= previous.box.top + previous.box.height &&
    right > left &&
    bottom > top
  ) {
    box = previous.box;
  } else {
    const pad = 96;
    const x = Math.max(0, Math.min(bounds.width - 1, Math.floor(left - pad)));
    const y = Math.max(0, Math.min(bounds.height - 1, Math.floor(top - pad)));
    const endX = Math.min(bounds.width, Math.max(x + 1, Math.ceil(right + pad)));
    const endY = Math.min(bounds.height, Math.max(y + 1, Math.ceil(bottom + pad)));
    box = { left: x, top: y, width: endX - x, height: endY - y, scaleX, scaleY };
    windows.set(svg, {
      boardWidth: bounds.width,
      boardHeight: bounds.height,
      logicalWidth,
      logicalHeight,
      box,
    });
  }
  const assign = (key: "left" | "top" | "width" | "height" | "position", value: string) => {
    if (svg.style[key] !== value) svg.style[key] = value;
  };
  assign("position", "absolute");
  assign("left", box.left + "px");
  assign("top", box.top + "px");
  assign("width", box.width + "px");
  assign("height", box.height + "px");
  set(svg, "width", String(box.width));
  set(svg, "height", String(box.height));
  set(
    svg,
    "viewBox",
    `${box.left / scaleX} ${box.top / scaleY} ${box.width / scaleX} ${box.height / scaleY}`,
  );
  set(svg, "preserveAspectRatio", "none");
  set(svg, "overflow", "hidden");
  if (box.left || box.top || box.width < bounds.width || box.height < bounds.height)
    set(svg, "data-svg-viewport", "true");
  else svg.removeAttribute("data-svg-viewport");
  return box;
}
export function clearSvgViewport(svg: SVGSVGElement) {
  const pending = pendingZooms.get(svg);
  if (pending) clearTimeout(pending.timer);
  pendingZooms.delete(svg);
  if (!windows.has(svg)) return;
  windows.delete(svg);
  for (const key of ["position", "left", "top", "width", "height", "transform", "transform-origin", "will-change"] as const)
    svg.style.removeProperty(key);
  svg.removeAttribute("data-svg-viewport");
  svg.removeAttribute("preserveAspectRatio");
}
