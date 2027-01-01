import { createContext, useContext, useLayoutEffect } from "react";
import type { BoundingRect, OriginX } from "@pod/types/common";
import type {
  OnDragMouseDown,
  OnResizeMouseDown,
  OnRotateMouseDown,
  ResizeHandlerType,
} from "../Controls/types";
import { RESIZE_CURSOR_MAP } from "../Controls/utils";

type Control = {
  rect: BoundingRect;
  textAlign?: OriginX;
  resizeable: boolean;
  rotatable: boolean;
  borderColor?: string;
  showSize: boolean;
  showDegrees: boolean;
  label?: string;
  drag: OnDragMouseDown;
  resize: OnResizeMouseDown;
  rotate: OnRotateMouseDown;
};
type Target = { cursor: string; start: OnDragMouseDown; click?: (event: MouseEvent) => void };
type Box = { transform: DOMMatrix; width: number; height: number };
type Layer = Target & { box: Box };
const corners: ResizeHandlerType[] = ["ne", "se", "sw", "nw"];
// Geometry matches RectControl.module.css (CSS pixels, independent of zoom).
const rotationOffset = 19;
const rotationRadius = 9;
const resizeRadius = 7;
const borderWidth = 2;
const rotationIcon =
  "M15.25 18.48V15a.75.75 0 10-1.5 0v4c0 .97.78 1.75 1.75 1.75h4a.75.75 0 100-1.5h-2.6a8.75 8.75 0 00-2.07-15.53.75.75 0 10-.49 1.42 7.25 7.25 0 01.91 13.34zM8.75 5.52V9a.75.75 0 001.5 0V5c0-.97-.78-1.75-1.75-1.75h-4a.75.75 0 000 1.5h2.6a8.75 8.75 0 002.18 15.57.75.75 0 00.47-1.43 7.25 7.25 0 01-1-13.37z"; // RectControl/rotation.svg

export function boxFor(rect: BoundingRect, align?: OriginX): Box {
  const { width, height, left, top, angle } = rect;
  const x = align
    ? align === "left"
      ? 0
      : align === "right"
        ? width
        : width / 2
    : rect.originX === "center"
      ? width / 2
      : 0;
  const y = align || rect.originY === "center" ? height / 2 : 0;
  const transform = new DOMMatrix().translate(left - x + width / 2, top - y + height / 2);
  if (align)
    transform
      .translateSelf(x - width / 2, 0)
      .rotateSelf(angle)
      .translateSelf(width / 2 - x, 0);
  else transform.rotateSelf(angle);
  return { width, height, transform };
}

function local(box: Box, point: DOMPoint) {
  return point.matrixTransform(box.transform.inverse());
}
function inside(box: Box, p: DOMPoint) {
  return Math.abs(p.x) <= box.width / 2 && Math.abs(p.y) <= box.height / 2;
}
function points(box: Box, scale: number) {
  const w = Math.max(0, (box.width * scale) / 2 - borderWidth),
    h = Math.max(0, (box.height * scale) / 2 - borderWidth);
  return [
    [w, -h],
    [w, h],
    [-w, h],
    [-w, -h],
  ];
}

export class CanvasInteraction {
  control?: Control;
  layers = new Map<number, Layer>();
  order: number[] = [];
  scale = 1;
  padding = 48;
  viewportOffsetX = 0;
  viewportOffsetY = 0;
  invalidate = () => {};
  center?: DOMPoint;
  hover?: Layer;

  registerControl(control: Control) {
    this.control = control;
    this.invalidate();
    return () => {
      if (this.control === control) {
        this.control = undefined;
        this.invalidate();
      }
    };
  }
  hit(point: DOMPoint): Target | undefined {
    const c = this.control;
    if (c) {
      const box = boxFor(c.rect, c.textAlign);
      const p = local(box, point);
      const x = p.x * this.scale,
        y = p.y * this.scale;
      if (
        c.rotatable &&
        Math.hypot(x, y + (box.height * this.scale) / 2 + rotationOffset) <= rotationRadius + 3
      )
        return { cursor: "ew-resize", start: c.rotate };
      if (c.resizeable) {
        const index = points(box, this.scale).findIndex(
          ([a, b]) => Math.hypot(x - a, y - b) <= resizeRadius + 3,
        );
        if (index >= 0)
          return {
            cursor: RESIZE_CURSOR_MAP[corners[index]],
            start: (e) => c.resize(e, corners[index]),
          };
      }
      if (inside(box, p)) return { cursor: "pointer", start: c.drag };
    }
    for (const id of this.order) {
      const layer = this.layers.get(id);
      if (layer && inside(layer.box, local(layer.box, point))) return layer;
    }
  }

  canvasOrigin(canvas: HTMLCanvasElement) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: bounds.left + this.padding - this.viewportOffsetX,
      y: bounds.top + this.padding - this.viewportOffsetY,
    };
  }
  bind(canvas: HTMLCanvasElement) {
    const locate = (e: MouseEvent | Touch) => {
      const origin = this.canvasOrigin(canvas);
      const p = new DOMPoint(
        (e.clientX - origin.x) / this.scale,
        (e.clientY - origin.y) / this.scale,
      );
      if (this.control) {
        const { e: x, f: y } = boxFor(this.control.rect, this.control.textAlign).transform;
        this.center = new DOMPoint(origin.x + x * this.scale, origin.y + y * this.scale);
      }
      return this.hit(p);
    };
    const down = (e: MouseEvent | TouchEvent) => {
      if ("button" in e && e.button !== 0) return;
      const target = locate("touches" in e ? e.touches[0] : e);
      if (!target) return;
      if ("button" in e || !target.click) e.preventDefault();
      e.stopPropagation();
      target.start(e);
    };
    const click = (e: MouseEvent) => {
      const target = locate(e);
      if (target) {
        e.stopPropagation();
        target.click?.(e);
      }
    };
    const hover = (e?: MouseEvent) => {
      const target = e && !e.buttons ? locate(e) : undefined;
      canvas.style.cursor = target?.cursor ?? "";
      const layer = target && "box" in target ? (target as Layer) : undefined;
      if (this.hover !== layer) {
        this.hover = layer;
        this.invalidate();
      }
    };
    const leave = () => hover();
    canvas.addEventListener("mousedown", down);
    canvas.addEventListener("touchstart", down, { passive: false });
    canvas.addEventListener("click", click);
    canvas.addEventListener("mousemove", hover);
    canvas.addEventListener("mouseleave", leave);
    return () => {
      canvas.removeEventListener("mousedown", down);
      canvas.removeEventListener("touchstart", down);
      canvas.removeEventListener("click", click);
      canvas.removeEventListener("mousemove", hover);
      canvas.removeEventListener("mouseleave", leave);
    };
  }

  draw(ctx: CanvasRenderingContext2D) {
    const c = this.control;
    const theme = getComputedStyle(ctx.canvas);
    const token = (name: string, fallback: string) =>
      theme.getPropertyValue(name).trim() || fallback;
    const color = token("--editor-selection", "#00c4cc");
    const handleSurface = token("--editor-handle-surface", "#fff");
    const angleSurface = token("--editor-angle-surface", "rgba(0,0,0,.6)");
    const sizeSurface = token("--editor-size-surface", color);
    const sizeText = token("--editor-size-text", token("--editor-selection-text", "#103438"));
    const labelRadius = parseFloat(token("--editor-label-radius", "0")) || 0;
    const themedShadow = !!theme.getPropertyValue("--editor-handle-shadow").trim();
    const outline = (box: Box, stroke: string, inset = 0) => {
      const { a, b, c, d, e, f } = box.transform;
      ctx.transform(a, b, c, d, e, f);
      ctx.scale(1 / this.scale, 1 / this.scale);
      const w = (box.width * this.scale) / 2,
        h = (box.height * this.scale) / 2;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = borderWidth;
      ctx.strokeRect(
        -w + inset,
        -h + inset,
        Math.max(0, 2 * (w - inset)),
        Math.max(0, 2 * (h - inset)),
      );
      return { w, h };
    };
    if (this.hover && [...this.layers.values()].includes(this.hover)) {
      ctx.save();
      outline(this.hover.box, color);
      ctx.restore();
    }
    if (!c) return;
    const box = boxFor(c.rect, c.textAlign);
    const stroke = c.borderColor || color;
    const { w, h } = outline(box, stroke, borderWidth / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 1]);
    ctx.beginPath();
    ctx.moveTo(-w + borderWidth, 0);
    ctx.lineTo(w - borderWidth, 0);
    ctx.moveTo(0, -h + borderWidth);
    ctx.lineTo(0, h - borderWidth);
    ctx.stroke();
    ctx.setLineDash([]);
    const disk = (x: number, y: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const handle = (x: number, y: number, r: number) => {
      ctx.save();
      ctx.shadowColor = themedShadow ? "rgba(0,0,0,.24)" : "rgba(57,76,96,.15)";
      ctx.shadowBlur = themedShadow ? 6 : 5;
      ctx.shadowOffsetY = themedShadow ? 2 : 0;
      disk(x, y, r + (themedShadow ? 2 : 1), themedShadow ? "#fff" : "rgba(53,71,90,.2)");
      ctx.restore();
      if (themedShadow) disk(x, y, r + 1, color);
      disk(x, y, r, handleSurface);
    };
    ctx.font = "12px " + (theme.fontFamily || "sans-serif");
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    if (c.rotatable) {
      ctx.fillStyle = stroke;
      ctx.fillRect(-1, -h - 10, 2, 12);
      handle(0, -h - rotationOffset, rotationRadius);
      ctx.save();
      ctx.translate(-6, -h - rotationOffset - 6);
      ctx.scale(0.5, 0.5);
      ctx.fillStyle = "#000";
      ctx.fill(new Path2D(rotationIcon));
      ctx.restore();
    }
    const badge = (
      s: string,
      x: number,
      y: number,
      padding: number,
      height: number,
      background: string,
      foreground: string,
      align: "left" | "center" = "center",
    ) => {
      const width = ctx.measureText(s).width + padding * 2;
      const left = align === "left" ? x : x - width / 2;
      ctx.fillStyle = background;
      ctx.beginPath();
      ctx.roundRect(left, y, width, height, Math.min(labelRadius, width / 2, height / 2));
      ctx.fill();
      ctx.fillStyle = foreground;
      ctx.fillText(s, left + width / 2, y + height / 2);
    };
    if (c.showSize)
      badge(
        Math.round(box.width) + "x" + Math.round(box.height),
        0,
        h + 1,
        3,
        18,
        sizeSurface,
        sizeText,
      );
    if (c.showDegrees && c.rotatable)
      badge(Math.round(c.rect.angle) + "deg", 8, -h - 10, 6, 24, angleSurface, "#fff", "left");
    if (c.label) {
      ctx.font = "bold 18px " + (theme.fontFamily || "sans-serif");
      ctx.fillStyle = color;
      ctx.fillText(c.label, 0, 0, Math.max(1, w * 1.8));
    }
    if (c.resizeable) for (const [x, y] of points(box, this.scale)) handle(x, y, resizeRadius);
  }
}

export const CanvasContext = createContext<CanvasInteraction | null>(null);
export function useCanvasControl(control: Control) {
  "use no memo";
  const surface = useContext(CanvasContext);
  useLayoutEffect(() => surface?.registerControl(control), [surface, control]);
  return !!surface;
}
