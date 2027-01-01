import type { Point, Size } from "../core/types.js";
import {
  fitEditorZoom,
  stepEditorZoom,
  continuousEditorZoom,
  normalizedZoomWheelDelta,
  wheelEditorZoom,
  MAX_WHEEL_ZOOM_FRAME_PIXELS,
  MAX_WHEEL_ZOOM_PENDING_PIXELS,
} from "../core/zoom.js";
import type { EditorController } from "./controller.js";

export interface EditorViewportOptions {
  gutter?: number;
  zoom?: number;
  onZoom?: (zoom: number) => void;
}
export interface EditorViewport {
  readonly host: HTMLElement;
  readonly content: HTMLDivElement;
  readonly artboard: HTMLDivElement;
  readonly zoom: number;
  setZoom(zoom: number): void;
  fit(): void;
  setSize(size: Size): void;
  dispose(): void;
}
/** Real native scroll viewport; center anchor is measured before resizing the
 * work area, then restored with scrollLeft/Top after browser layout clamps. */
export function createEditorViewport(
  host: HTMLElement,
  initial: Size,
  options: EditorViewportOptions = {},
): EditorViewport {
  const gutter = options.gutter ?? 50,
    previousOverflow = host.style.overflow,
    previousAnchor = host.style.overflowAnchor;
  host.style.overflow = "auto";
  host.style.overflowAnchor = "none";
  const content = document.createElement("div"),
    artboard = document.createElement("div");
  content.style.position = "relative";
  artboard.style.position = "absolute";
  artboard.dataset.renderlatticeArtboard = "";
  content.append(artboard);
  host.append(content);
  let size = { ...initial },
    zoom =
      options.zoom ??
      fitEditorZoom(size, { width: host.clientWidth, height: host.clientHeight }, 1.2) ??
      1;
  function layout() {
    const width = size.width * zoom,
      height = size.height * zoom;
    const w = Math.max(host.clientWidth, width + 2 * gutter),
      h = Math.max(host.clientHeight, height + 2 * gutter);
    Object.assign(content.style, { width: `${w}px`, height: `${h}px` });
    Object.assign(artboard.style, {
      width: `${width}px`,
      height: `${height}px`,
      left: `${(w - width) / 2}px`,
      top: `${(h - height) / 2}px`,
    });
  }
  const center = () => {
    const r = host.getBoundingClientRect();
    return {
      x: r.left + host.clientLeft + host.clientWidth / 2,
      y: r.top + host.clientTop + host.clientHeight / 2,
    };
  };
  function setZoom(value: number) {
    if (!(value > 0) || !Number.isFinite(value) || value === zoom) return;
    const origin = center(),
      before = artboard.getBoundingClientRect();
    const x = before.width ? (origin.x - before.left) / before.width : 0.5,
      y = before.height ? (origin.y - before.top) / before.height : 0.5;
    zoom = value;
    layout();
    const after = artboard.getBoundingClientRect(),
      next = center();
    host.scrollLeft +=
      after.left + after.width * (after.width <= host.clientWidth ? 0.5 : x) - next.x;
    host.scrollTop +=
      after.top + after.height * (after.height <= host.clientHeight ? 0.5 : y) - next.y;
    options.onZoom?.(zoom);
  }
  function fit() {
    const next = fitEditorZoom(size, { width: host.clientWidth, height: host.clientHeight });
    if (next !== undefined) setZoom(next);
  }
  layout();
  const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(layout);
  resize?.observe(host);
  return {
    host,
    content,
    artboard,
    get zoom() {
      return zoom;
    },
    setZoom,
    fit,
    setSize(next) {
      size = { ...next };
      layout();
    },
    dispose() {
      resize?.disconnect();
      content.remove();
      host.style.overflow = previousOverflow;
      host.style.overflowAnchor = previousAnchor;
    },
  };
}
export interface PointerBindingOptions {
  viewport: HTMLElement;
  artboard: HTMLElement;
  controller: EditorController;
  getZoom: () => number;
  /** Optional transparent native control surface outside the artboard. */
  overlay?: HTMLElement | SVGElement;
  /** Existing artwork-inside blank behaviour can be opted in independently. */
  clearInside?: boolean;
}
/** Pointer capture belongs to one pointer-down gesture; no global mouseup
 * clearing selection, and a moved/retraced blank gesture is not a click. */
export function bindEditorPointer(options: PointerBindingOptions): () => void {
  const { viewport, artboard, controller } = options;
  let active: { id: number; start: Point; blank: boolean; moved: boolean } | null = null;
  function point(event: PointerEvent): Point {
    const rect = artboard.getBoundingClientRect(),
      z = options.getZoom();
    return { x: (event.clientX - rect.left) / z, y: (event.clientY - rect.top) / z };
  }
  function allowed(target: EventTarget | null) {
    if (
      !(target instanceof Element) ||
      target.closest("button,input,select,textarea,a,[contenteditable],[role=menu],[role=dialog]")
    )
      return false;
    return (
      target === viewport ||
      target === artboard ||
      artboard.contains(target) ||
      target === options.overlay ||
      !!options.overlay?.contains(target) ||
      target === artboard.parentElement
    );
  }
  function down(event: PointerEvent) {
    if (active || !event.isPrimary || event.button !== 0 || !allowed(event.target)) return;
    const p = point(event),
      hit = controller.pointerDown(
        p,
        options.getZoom(),
        event.metaKey || event.ctrlKey || event.shiftKey,
      );
    const { width, height } = controller.current.scene,
      inside = p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
    if (hit) event.preventDefault();
    active = {
      id: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      blank: !hit && (!inside || !!options.clearInside),
      moved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }
  let moveFrame = 0,
    pendingMove: { point: Point; shiftKey: boolean; altKey: boolean } | undefined;
  function flushMove() {
    if (moveFrame) cancelAnimationFrame(moveFrame);
    moveFrame = 0;
    const next = pendingMove;
    pendingMove = undefined;
    if (next && active && !active.blank && controller.dragging)
      controller.pointerMove(next.point, next);
  }
  function move(event: PointerEvent) {
    if (!active || active.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - active.start.x, event.clientY - active.start.y) > 5)
      active.moved = true;
    if (!active.blank && controller.dragging) {
      pendingMove = { point: point(event), shiftKey: event.shiftKey, altKey: event.altKey };
      if (!moveFrame) moveFrame = requestAnimationFrame(flushMove);
    }
  }
  function up(event: PointerEvent) {
    if (!active || active.id !== event.pointerId) return;
    flushMove();
    const gesture = active;
    active = null;
    controller.pointerUp();
    const p = point(event),
      { width, height } = controller.current.scene,
      inside = p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
    if (
      gesture.blank &&
      !gesture.moved &&
      Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y) <= 5 &&
      (!inside || options.clearInside)
    )
      controller.clearSelection();
    if (viewport.hasPointerCapture(event.pointerId))
      viewport.releasePointerCapture(event.pointerId);
  }
  function cancel() {
    flushMove();
    active = null;
    controller.pointerCancel();
  }
  viewport.addEventListener("pointerdown", down);
  viewport.addEventListener("pointermove", move);
  viewport.addEventListener("pointerup", up);
  viewport.addEventListener("pointercancel", cancel);
  viewport.addEventListener("lostpointercapture", cancel);
  return () => {
    cancel();
    viewport.removeEventListener("pointerdown", down);
    viewport.removeEventListener("pointermove", move);
    viewport.removeEventListener("pointerup", up);
    viewport.removeEventListener("pointercancel", cancel);
    viewport.removeEventListener("lostpointercapture", cancel);
  };
}
/** Scoped wheel/pinch and keyboard input. Host provides logical viewport size
 * and its center-preserving zoom setter. No global wheel interception. */
export function bindEditorZoom(
  viewport: HTMLElement,
  getZoom: () => number,
  setZoom: (value: number) => void,
  fit: () => void,
) {
  let pending = 0,
    frame = 0,
    holdFrame = 0,
    holdDirection: 1 | -1 | null = null,
    last = 0;
  function stopWheel() {
    cancelAnimationFrame(frame);
    frame = 0;
    pending = 0;
  }
  function stopHold() {
    cancelAnimationFrame(holdFrame);
    holdFrame = 0;
    holdDirection = null;
  }
  function stop() {
    stopWheel();
    stopHold();
  }
  function tick() {
    frame = 0;
    const amount = Math.max(
      -MAX_WHEEL_ZOOM_FRAME_PIXELS,
      Math.min(MAX_WHEEL_ZOOM_FRAME_PIXELS, pending),
    );
    pending -= amount;
    const current = getZoom(),
      next = wheelEditorZoom(current, amount);
    if (next !== current) setZoom(next);
    if (next !== current && pending && wheelEditorZoom(next, pending) !== next)
      frame = requestAnimationFrame(tick);
    else pending = 0;
  }
  function wheel(event: WheelEvent) {
    if (event.defaultPrevented || (!event.metaKey && !event.ctrlKey)) return;
    const mode = event.deltaMode,
      delta = normalizedZoomWheelDelta(
        event.deltaX,
        event.deltaY,
        mode,
        viewport.clientHeight,
        event.ctrlKey && !event.metaKey,
      );
    if (!delta) return;
    event.preventDefault();
    stopHold();
    if (Math.sign(delta) !== Math.sign(pending) && Math.abs(pending) > MAX_WHEEL_ZOOM_FRAME_PIXELS)
      pending = 0;
    pending = Math.max(
      -MAX_WHEEL_ZOOM_PENDING_PIXELS,
      Math.min(MAX_WHEEL_ZOOM_PENDING_PIXELS, pending + delta),
    );
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function hold(time: number) {
    if (holdDirection === null) return;
    const current = getZoom(),
      next = continuousEditorZoom(current, holdDirection, time - last);
    last = time;
    if (next !== current) setZoom(next);
    if (next !== current) holdFrame = requestAnimationFrame(hold);
    else stopHold();
  }
  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || (!event.metaKey && !event.ctrlKey)) return;
    const direction = event.key === "+" || event.key === "=" ? 1 : event.key === "-" ? -1 : null;
    if (direction !== null) {
      event.preventDefault();
      stopWheel();
      if (event.repeat) {
        if (holdDirection !== direction) {
          stopHold();
          holdDirection = direction;
          last = performance.now();
          holdFrame = requestAnimationFrame(hold);
        }
      } else {
        stopHold();
        setZoom(stepEditorZoom(getZoom(), direction));
      }
    } else if (event.key === "0") {
      event.preventDefault();
      stop();
      fit();
    }
  }
  function release(event: KeyboardEvent) {
    if (["+", "=", "-", "Meta", "Control"].includes(event.key)) stopHold();
  }
  function visibility() {
    if (document.hidden) stop();
  }
  // A new gesture or a toolbar click supersedes queued wheel animation.
  document.addEventListener("pointerdown", stop, true);
  viewport.addEventListener("wheel", wheel, { passive: false });
  viewport.addEventListener("keydown", key);
  window.addEventListener("keyup", release);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    stop();
    document.removeEventListener("pointerdown", stop, true);
    viewport.removeEventListener("wheel", wheel);
    viewport.removeEventListener("keydown", key);
    window.removeEventListener("keyup", release);
    window.removeEventListener("blur", stop);
    document.removeEventListener("visibilitychange", visibility);
  };
}
