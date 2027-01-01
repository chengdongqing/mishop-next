import { createContext, useContext, useLayoutEffect } from "react";
import type { BoundingRect, OriginX } from "@pod/types/common";
import type { OnDragMouseDown, OnResizeMouseDown, OnRotateMouseDown } from "../Controls/types";
import { sceneToLayer } from "render-lattice/core";
import {
  controlCursor,
  controlLayerFromRect,
  rectControlGeometry,
  hitRectControl,
  drawLayerHover,
  drawRectControl,
} from "render-lattice/editor";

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
type Box = ReturnType<typeof controlLayerFromRect>;
type Layer = Target & { box: Box };

/** Host-authored layer bounds have already consumed their imported scale. */
export function boxFor(rect: BoundingRect, align?: OriginX): Box {
  return controlLayerFromRect({ ...rect, scaleX: 1, scaleY: 1 }, align);
}
function inside(box: Box, point: DOMPoint) {
  const local = sceneToLayer(point, box);
  return local.x >= 0 && local.x <= box.width && local.y >= 0 && local.y <= box.height;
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
  private overlayInvalidate?: () => void;
  private overlayPaintNow?: () => void;
  private overlayScale = NaN;
  /** Selection/hover changes never need to rerasterize artwork when controls
   * are on a separate Canvas. Main content still owns scene invalidation. */
  invalidateControls() {
    if (this.overlayInvalidate) this.overlayInvalidate();
    else this.invalidate();
  }
  attachOverlay(invalidate: () => void, paintNow?: () => void) {
    this.overlayInvalidate = invalidate;
    this.overlayPaintNow = paintNow;
    this.overlayScale = this.scale;
    // Remove previously inlined selection chrome from the content frame.
    this.invalidate();
    invalidate();
    return () => {
      if (this.overlayInvalidate !== invalidate) return;
      this.overlayInvalidate = undefined;
      this.overlayPaintNow = undefined;
      this.invalidate();
    };
  }
  setPresentationScale(scale: number, force = false) {
    if (this.scale === scale && !force) return;
    this.scale = scale;
    this.overlayScale = scale;
    // During a held camera update the separate control canvas must share the
    // exact same presentation frame, not lag one RAF behind the artwork.
    (this.overlayPaintNow ?? this.overlayInvalidate)?.();
  }
  drawInline(ctx: CanvasRenderingContext2D) {
    if (!this.overlayInvalidate) this.draw(ctx);
    else if (this.hover && ![...this.layers.values()].includes(this.hover)) {
      this.hover = undefined;
      this.overlayInvalidate();
    } else if (this.overlayScale !== this.scale) {
      this.overlayScale = this.scale;
      this.overlayInvalidate();
    }
  }
  center?: DOMPoint;
  hover?: Layer;

  registerControl(control: Control) {
    this.control = control;
    this.invalidateControls();
    return () => {
      if (this.control === control) {
        this.control = undefined;
        this.invalidateControls();
      }
    };
  }
  hit(point: DOMPoint): Target | undefined {
    const c = this.control;
    if (c) {
      const geometry = rectControlGeometry(boxFor(c.rect, c.textAlign), this.scale);
      const target = hitRectControl(geometry, point, this.scale, c);
      if (target === "rotate") return { cursor: controlCursor(target), start: c.rotate };
      if (target === "move") return { cursor: controlCursor(target), start: c.drag };
      if (target) return { cursor: controlCursor(target), start: (e) => c.resize(e, target) };
    }
    for (const id of this.order) {
      const layer = this.layers.get(id);
      if (layer && inside(layer.box, point)) return layer;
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
    return this.bindTarget(canvas, canvas);
  }
  bindOverlay(overlay: HTMLCanvasElement, artboard: HTMLCanvasElement) {
    return this.bindTarget(overlay, artboard);
  }
  private bindTarget(canvas: HTMLCanvasElement, artboard: HTMLCanvasElement) {
    const locate = (e: MouseEvent | Touch) => {
      const origin = this.canvasOrigin(artboard);
      const p = new DOMPoint(
        (e.clientX - origin.x) / this.scale,
        (e.clientY - origin.y) / this.scale,
      );
      if (this.control) {
        const {
          center: { x, y },
        } = rectControlGeometry(boxFor(this.control.rect, this.control.textAlign), this.scale);
        this.center = new DOMPoint(origin.x + x * this.scale, origin.y + y * this.scale);
      }
      return this.hit(p);
    };
    const down = (e: MouseEvent | TouchEvent) => {
      if ("button" in e && e.button !== 0) return;
      if ("touches" in e && e.touches.length !== 1) return;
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
        this.invalidateControls();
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
      if (canvas !== artboard) {
        this.hover = undefined;
        this.invalidateControls();
      }
    };
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.hover && [...this.layers.values()].includes(this.hover)) {
      drawLayerHover(ctx, this.hover.box, this.scale);
    }
    const control = this.control;
    if (!control) return;
    drawRectControl(
      ctx,
      rectControlGeometry(boxFor(control.rect, control.textAlign), this.scale),
      this.scale,
      control,
    );
  }
}

export const CanvasContext = createContext<CanvasInteraction | null>(null);
export function useCanvasControl(control: Control) {
  "use no memo";
  const surface = useContext(CanvasContext);
  useLayoutEffect(() => surface?.registerControl(control), [surface, control]);
  return !!surface;
}
