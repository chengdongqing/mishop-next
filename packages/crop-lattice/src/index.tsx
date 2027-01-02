"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  createCrop,
  handles,
  initialCrop,
  moveCrop,
  resizeCentered,
  resizeCropWithHandle,
  validAspect,
  type CropHandle,
  type CropPoint,
  type CropRect,
} from "./geometry";
export type CanvasCropSelection = { image: HTMLImageElement; rect: CropRect };
export type CanvasCropEditorProps = {
  src: string | null;
  aspectRatio?: number;
  shapeSrc?: string;
  minHeight?: number;
  minWidth?: number;
  maxWidth?: number;
  maxHeight?: number;
  label: string;
  disabled?: boolean;
  onChange: (selection: CanvasCropSelection | null) => void;
  onError?: () => void;
};
const DEFAULT_MIN_CROP_SIZE = 16;
type Display = { width: number; height: number; scale: number; pad: number; handleSize: number };
type Gesture = {
  pointer: number;
  mode: "move" | "create" | CropHandle;
  start: CropPoint;
  rect: CropRect;
};
const toDisplay = (rect: CropRect, display: Display): CropRect => ({
  x: display.pad + rect.x * display.scale,
  y: display.pad + rect.y * display.scale,
  width: rect.width * display.scale,
  height: rect.height * display.scale,
});
const inside = (point: CropPoint, rect: CropRect) =>
  point.x >= rect.x &&
  point.y >= rect.y &&
  point.x <= rect.x + rect.width &&
  point.y <= rect.y + rect.height;
function targetAt(
  point: CropPoint,
  crop: CropRect,
  cornersOnly: boolean,
  hitRadius: number,
): Gesture["mode"] {
  // Resize targets should stay distinct even on a minimum-sized selection.
  // Cap the hit region relative to adjacent handle spacing, then choose the
  // closest candidate instead of favoring the first corner in array order.
  const spacing = Math.min(crop.width, crop.height) / (cornersOnly ? 1 : 2);
  const radius = Math.min(hitRadius, spacing * 0.42);
  let closest: CropHandle | undefined;
  let distance = Infinity;
  for (const item of handles(crop, cornersOnly)) {
    const dx = point.x - item.point.x;
    const dy = point.y - item.point.y;
    if (Math.abs(dx) > radius || Math.abs(dy) > radius) continue;
    const next = dx * dx + dy * dy;
    if (next < distance) {
      distance = next;
      closest = item.handle;
    }
  }
  if (closest) return closest;
  return inside(point, crop) ? "move" : "create";
}
type PhotoCache = { image: HTMLImageElement; canvas: HTMLCanvasElement; key: string };
function paintCrop(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  crop: CropRect,
  display: Display,
  shape: HTMLImageElement | null,
  maskRef: { current: HTMLCanvasElement | null },
  photoRef: { current: PhotoCache | null },
  phase: number,
  disabled: boolean,
  focused: boolean,
  cornersOnly: boolean,
) {
  const { pad, width, height, handleSize } = display;
  const cssW = width + 2 * pad,
    cssH = height + 2 * pad;
  const ratio = Math.min(
    window.devicePixelRatio || 1,
    4096 / Math.max(cssW, cssH),
    Math.sqrt(12_000_000 / (cssW * cssH)),
  );
  const w = Math.max(1, Math.round(cssW * ratio)),
    h = Math.max(1, Math.round(cssH * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // Resample an original photo only when source or display size changes.
  // All drag frames copy the small device-resolution buffer instead.
  const photoKey = `${w}:${h}:${pad}:${width}:${height}`;
  let photo = photoRef.current;
  if (!photo || photo.image !== image || photo.key !== photoKey) {
    const buffer = photo?.canvas ?? document.createElement("canvas");
    buffer.width = w;
    buffer.height = h;
    const bc = buffer.getContext("2d");
    if (!bc) return;
    bc.setTransform(w / cssW, 0, 0, h / cssH, 0, 0);
    bc.imageSmoothingEnabled = true;
    bc.imageSmoothingQuality = "high";
    bc.drawImage(image, pad, pad, width, height);
    photo = { image, canvas: buffer, key: photoKey };
    photoRef.current = photo;
  }
  ctx.resetTransform();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(photo.canvas, 0, 0);
  ctx.setTransform(w / cssW, 0, 0, h / cssH, 0, 0);
  const selection = toDisplay(crop, display);
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, width, height);
  ctx.clip();
  if (shape) {
    // Build only the translucent overlay offscreen, then cut the shape alpha
    // from it. This avoids erasing the original photo on the main canvas.
    const mask = maskRef.current ?? (maskRef.current = document.createElement("canvas"));
    if (mask.width !== w) mask.width = w;
    if (mask.height !== h) mask.height = h;
    const mc = mask.getContext("2d");
    if (mc) {
      mc.setTransform(w / cssW, 0, 0, h / cssH, 0, 0);
      mc.globalCompositeOperation = "source-over";
      mc.clearRect(0, 0, cssW, cssH);
      mc.fillStyle = "rgba(0,0,0,.5)";
      mc.fillRect(pad, pad, width, height);
      mc.globalCompositeOperation = "destination-out";
      mc.drawImage(shape, selection.x, selection.y, selection.width, selection.height);
      mc.globalCompositeOperation = "source-over";
      ctx.drawImage(mask, 0, 0, cssW, cssH);
    }
  } else {
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.beginPath();
    ctx.rect(pad, pad, width, height);
    ctx.rect(selection.x, selection.y, selection.width, selection.height);
    ctx.fill("evenodd");
  }
  ctx.restore();
  // Original ReactCrop marching-ants border and translucent square handles.
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#fff";
  ctx.strokeRect(selection.x, selection.y, selection.width, selection.height);
  ctx.strokeStyle = "#444";
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = -phase;
  ctx.strokeRect(selection.x, selection.y, selection.width, selection.height);
  ctx.setLineDash([]);
  if (focused) {
    ctx.strokeStyle = "#0088ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(selection.x, selection.y, selection.width, selection.height);
    ctx.lineWidth = 1;
  }
  if (!disabled) {
    const spacing = Math.min(selection.width, selection.height) / (cornersOnly ? 1 : 2);
    const size = Math.max(1, Math.min(handleSize, spacing * 0.58));
    for (const { point } of handles(selection, cornersOnly)) {
      ctx.fillStyle = "rgba(0,0,0,.2)";
      ctx.strokeStyle = "rgba(255,255,255,.7)";
      ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size);
      ctx.strokeRect(point.x - size / 2 + 0.5, point.y - size / 2 + 0.5, size - 1, size - 1);
    }
  }
  ctx.restore();
}
/** One visible native canvas for photo, mask, selection, handles and hit tests.
 * The public selection is always in oriented source pixels, independent of DPI,
 * panel width, browser zoom, or consumer-specific upload/output semantics. */
export default function CanvasCropEditor({
  src,
  aspectRatio,
  shapeSrc,
  minHeight = DEFAULT_MIN_CROP_SIZE,
  minWidth = DEFAULT_MIN_CROP_SIZE,
  maxWidth,
  maxHeight,
  label,
  disabled = false,
  onChange,
  onError,
}: CanvasCropEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null),
    canvasRef = useRef<HTMLCanvasElement>(null),
    maskRef = useRef<HTMLCanvasElement | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const photoRef = useRef<PhotoCache | null>(null);
  const pendingCrop = useRef<CropRect | null>(null);
  const dragFrame = useRef(0);
  const cancelPending = () => {
    cancelAnimationFrame(dragFrame.current);
    dragFrame.current = 0;
    pendingCrop.current = null;
  };
  const commitPending = () => {
    cancelAnimationFrame(dragFrame.current);
    dragFrame.current = 0;
    const next = pendingCrop.current;
    pendingCrop.current = null;
    if (next) setCrop(next);
  };
  const callbacks = useRef({ onChange, onError });
  useLayoutEffect(() => {
    callbacks.current = { onChange, onError };
  }, [onChange, onError]);
  const [image, setImage] = useState<HTMLImageElement | null>(null),
    [shape, setShape] = useState<HTMLImageElement | null>(null),
    [crop, setCrop] = useState<CropRect | null>(null),
    [available, setAvailable] = useState({ width: 0, height: 0, coarse: false });
  const a = validAspect(aspectRatio);
  useEffect(() => {
    setImage(null);
    setCrop(null);
    gesture.current = null;
    cancelPending();
    if (!src) return;
    let alive = true;
    const next = new Image();
    next.onload = () => {
      if (!alive) return;
      if (!next.naturalWidth || !next.naturalHeight) {
        callbacks.current.onError?.();
        return;
      }
      setImage(next);
      setCrop(initialCrop({ width: next.naturalWidth, height: next.naturalHeight }, a));
    };
    next.onerror = () => {
      if (alive) callbacks.current.onError?.();
    };
    next.src = src;
    return () => {
      alive = false;
      next.onload = next.onerror = null;
    };
  }, [src, a]);
  useEffect(() => {
    setShape(null);
    if (!shapeSrc) return;
    let alive = true;
    const next = new Image();
    next.onload = () => {
      if (alive) setShape(next);
    };
    next.src = shapeSrc;
    return () => {
      alive = false;
      next.onload = null;
    };
  }, [shapeSrc]);
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const media = window.matchMedia("(pointer: coarse)");
    const measure = () => {
      const width = host.clientWidth;
      const height = Math.min(maxHeight ?? Infinity, window.innerHeight * 0.65);
      const coarse = media.matches;
      setAvailable((old) =>
        old.width === width && old.height === height && old.coarse === coarse
          ? old
          : { width, height, coarse },
      );
    };
    const resize = new ResizeObserver(measure);
    resize.observe(host);
    window.addEventListener("resize", measure);
    media.addEventListener("change", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
      media.removeEventListener("change", measure);
    };
  }, [maxHeight]);
  const pad = available.coarse ? 13 : 8;
  const scale = image
    ? Math.min(
        1,
        Math.max(0, available.width - pad * 2) / image.naturalWidth,
        Math.max(0, available.height - pad * 2) / image.naturalHeight,
      )
    : 0;
  const display: Display = {
    width: image ? image.naturalWidth * scale : 0,
    height: image ? image.naturalHeight * scale : 0,
    scale,
    pad,
    handleSize: available.coarse ? 24 : 12,
  };
  const cornersOnly = !!a || available.coarse;
  const paintRef = useRef<(time: number) => void>(() => {});
  useLayoutEffect(() => {
    paintRef.current = (time) => {
      const canvas = canvasRef.current;
      if (canvas && image && crop && scale > 0)
        paintCrop(
          canvas,
          image,
          crop,
          display,
          shape,
          maskRef,
          photoRef,
          time,
          disabled,
          canvas.matches(":focus-visible"),
          cornersOnly,
        );
    };
    paintRef.current(0);
  });
  useLayoutEffect(() => {
    callbacks.current.onChange(image && crop ? { image, rect: crop } : null);
  }, [image, crop]);
  const hasDisplay = scale > 0;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || disabled) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      visible = false,
      last = 0;
    const tick = (now: number) => {
      frame = 0;
      if (!visible || reduced.matches || document.hidden) return;
      if (!gesture.current && now - last >= 50) {
        last = now;
        paintRef.current((now / 50) % 20);
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (visible && !reduced.matches && !document.hidden && !frame)
        frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else start();
    });
    observer.observe(canvas);
    reduced.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
    };
  }, [image, disabled, hasDisplay]);
  useEffect(
    () => () => {
      cancelPending();
      if (maskRef.current) maskRef.current.width = maskRef.current.height = 0;
      if (photoRef.current) photoRef.current.canvas.width = photoRef.current.canvas.height = 0;
    },
    [],
  );
  const pos = (event: PointerEvent<HTMLCanvasElement>): CropPoint => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x:
        (((event.clientX - bounds.left) * (display.width + pad * 2)) / Math.max(bounds.width, 1) -
          pad) /
        scale,
      y:
        (((event.clientY - bounds.top) * (display.height + pad * 2)) / Math.max(bounds.height, 1) -
          pad) /
        scale,
    };
  };
  const minNaturalHeight = Math.max(1, minHeight / Math.max(scale, 0.0001)),
    minNaturalWidth = Math.max(1, minWidth / Math.max(scale, 0.0001));
  const pointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !crop || !image || !scale || event.button !== 0) return;
    const point = pos(event),
      mode = targetAt(point, crop, cornersOnly, display.handleSize / (2 * scale) + 3 / scale);
    gesture.current = { pointer: event.pointerId, mode, start: point, rect: crop };
    event.currentTarget.style.cursor =
      mode === "create" ? "crosshair" : mode === "move" ? "move" : `${mode}-resize`;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    event.preventDefault();
  };
  const pointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !image || !crop || !scale) return;
    const point = pos(event),
      active = gesture.current;
    if (!active) {
      const hit = targetAt(point, crop, cornersOnly, display.handleSize / (2 * scale) + 3 / scale);
      event.currentTarget.style.cursor =
        hit === "create" ? "crosshair" : hit === "move" ? "move" : `${hit}-resize`;
      return;
    }
    if (active.pointer !== event.pointerId) return;
    const size = { width: image.naturalWidth, height: image.naturalHeight },
      delta = { x: point.x - active.start.x, y: point.y - active.start.y };
    if (active.mode === "create" && Math.hypot(delta.x, delta.y) * scale < 3) return;
    const resized =
      active.mode !== "move" && active.mode !== "create"
        ? resizeCropWithHandle(
            active.rect,
            delta,
            active.mode,
            size,
            a,
            minNaturalHeight,
            minNaturalWidth,
          )
        : null;
    const next =
      resized?.rect ??
      (active.mode === "move"
        ? moveCrop(active.rect, delta, size)
        : createCrop(active.start, point, size, a, minNaturalHeight, minNaturalWidth));
    if (resized) event.currentTarget.style.cursor = `${resized.handle}-resize`;
    if (next.width > 0 && next.height > 0) {
      // Rebase a move at the current pointer even when clamped to an edge;
      // reversing direction immediately moves the crop instead of requiring
      // the pointer to travel back over an accumulated out-of-image delta.
      if (active.mode === "move") {
        active.rect = next;
        active.start = point;
      }
      pendingCrop.current = next;
      if (!dragFrame.current) dragFrame.current = requestAnimationFrame(commitPending);
    }
  };
  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    if (gesture.current?.pointer !== event.pointerId) return;
    gesture.current = null;
    commitPending();
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const keyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (disabled || !crop || !image || !scale) return;
    const step = (event.shiftKey ? 10 : 2) / scale,
      size = { width: image.naturalWidth, height: image.naturalHeight };
    const directions: Record<string, CropPoint> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    if (directions[event.key]) {
      event.preventDefault();
      setCrop((old) => (old ? moveCrop(old, directions[event.key], size) : old));
    } else if (["+", "=", "-"].includes(event.key)) {
      event.preventDefault();
      setCrop((old) =>
        old
          ? resizeCentered(
              old,
              event.key === "-" ? -step : step,
              size,
              a,
              minNaturalHeight,
              minNaturalWidth,
            )
          : old,
      );
    }
  };
  return (
    <div
      ref={hostRef}
      data-canvas-crop-editor
      style={{
        width: "100%",
        maxWidth,
        maxHeight,
        marginInline: "auto",
        display: "flex",
        justifyContent: "center",
      }}
    >
      {image && crop && scale > 0 && (
        <canvas
          ref={canvasRef}
          data-native-crop-canvas
          role="application"
          aria-label={label}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : 0}
          style={{
            display: "block",
            width: display.width + 2 * pad,
            height: display.height + 2 * pad,
            touchAction: "none",
            cursor: disabled ? "default" : "crosshair",
            outline: "none",
            flexShrink: 0,
          }}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={() => {
            gesture.current = null;
            commitPending();
          }}
          onKeyDown={keyDown}
          onFocus={() => paintRef.current(0)}
          onBlur={() => paintRef.current(0)}
        />
      )}
    </div>
  );
}
