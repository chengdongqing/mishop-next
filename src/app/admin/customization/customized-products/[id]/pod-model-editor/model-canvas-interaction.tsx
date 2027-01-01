import { useContext, useLayoutEffect } from "react";
import {
  CanvasContext,
  CanvasInteraction,
  boxFor,
} from "@pod/components/ArtworkCanvas/interaction";
import { createLayerPointerMapper } from "@pod/components/Controls/layer-pointer-geometry";
import { updateMaskGeometry } from "@pod/components/Controls/MaskControl/mask-geometry";
import { mockupHomography } from "@/modules/customization/native-mockup-perspective";
import type { BoundingRect, Point } from "@pod/types/common";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import {
  modelCorners,
  modelProject,
  modelPolygon,
  drawProjectionControl,
  type ProjectionControl,
} from "./model-control-paint";

type HitLayer = {
  id: number;
  rect: BoundingRect;
  perspective?: IPerspectiveTransform;
  select: () => void;
};
type Input = MouseEvent | TouchEvent;
function coordinates(event: Input): Point {
  const p = "touches" in event ? event.touches[0] : event;
  return { x: p.clientX, y: p.clientY };
}
export class ModelCanvasInteraction extends CanvasInteraction {
  private projection?: ProjectionControl;
  private modelLayers: HitLayer[] = [];
  private element?: HTMLCanvasElement;
  private endGesture?: () => void;
  setModelLayers(layers: HitLayer[]) {
    this.modelLayers = layers;
    this.layers.clear();
    for (const layer of layers)
      this.layers.set(layer.id, {
        box: boxFor(layer.rect),
        cursor: "pointer",
        start: () => {},
        click: () => layer.select(),
      });
    // Handle layer hits with the inverse homography, never an unwarped AABB.
    this.order = [];
  }
  registerProjection(control: ProjectionControl) {
    this.projection = control;
    this.invalidate();
    return () => {
      if (this.projection === control) {
        this.projection = undefined;
        this.invalidate();
      }
    };
  }
  override bind(canvas: HTMLCanvasElement) {
    this.element = canvas;
    const stop = super.bind(canvas);
    return () => {
      this.endGesture?.();
      this.element = undefined;
      stop();
    };
  }
  private gesture(event: Input, control: ProjectionControl, direction?: "tr" | "br" | "bl" | "tl") {
    const canvas = this.element;
    if (!canvas) return;
    this.endGesture?.();
    const origin = this.canvasOrigin(canvas);
    const toLocal = createLayerPointerMapper(
      control.rect,
      this.scale,
      origin,
      control.mode === "mask" ? control.perspective : undefined,
    );
    const start = toLocal(coordinates(event));
    control.onStart();
    const move = (e: MouseEvent | TouchEvent) => {
      if ("touches" in e && !e.touches.length) return;
      if (e.cancelable) e.preventDefault();
      const point = toLocal(coordinates(e));
      const delta = { x: point.x - start.x, y: point.y - start.y };
      if (control.mode === "mask")
        control.onChange(updateMaskGeometry(control.mask, control.rect, delta, direction));
      else if (direction) {
        const initial = control.perspective[direction];
        const next = {
          ...control.perspective,
          [direction]: { x: initial.x + delta.x, y: initial.y + delta.y },
        };
        try {
          mockupHomography(control.rect.width, control.rect.height, next);
        } catch {
          return;
        }
        control.onChange(next);
      }
    };
    const finish = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("mouseup", finish);
      document.removeEventListener("touchend", finish);
      document.removeEventListener("touchcancel", finish);
      this.endGesture = undefined;
      control.onEnd();
    };
    this.endGesture = finish;
    document.addEventListener("mousemove", move);
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("mouseup", finish);
    document.addEventListener("touchend", finish);
    document.addEventListener("touchcancel", finish);
  }
  override hit(point: DOMPoint) {
    const control = this.projection;
    if (control) {
      const project = modelProject(
        control.rect,
        control.mode === "mask" ? control.perspective : undefined,
      );
      const directions = ["tr", "br", "bl", "tl"] as const;
      const points =
        control.mode === "mask"
          ? modelCorners(control.mask)
          : directions.map((key) => control.perspective[key]);
      for (let i = 0; i < points.length; i++) {
        const p = project(points[i]);
        if (Math.hypot(p.x - point.x, p.y - point.y) * this.scale <= 11)
          return {
            cursor:
              control.mode === "mask" ? (i % 2 === 0 ? "nesw-resize" : "nwse-resize") : "grab",
            start: (e: Input) => this.gesture(e, control, directions[i]),
          };
      }
      if (control.mode === "mask") {
        const p = createLayerPointerMapper(
          control.rect,
          1,
          { x: 0, y: 0 },
          control.perspective,
        )(point);
        const m = control.mask;
        if (p.x >= m.left && p.x <= m.left + m.width && p.y >= m.top && p.y <= m.top + m.height)
          return { cursor: "move", start: (e: Input) => this.gesture(e, control) };
      }
    } else {
      const rectTarget = super.hit(point);
      if (rectTarget) return rectTarget;
    }
    for (const layer of this.modelLayers) {
      const p = createLayerPointerMapper(layer.rect, 1, { x: 0, y: 0 }, layer.perspective)(point);
      if (p.x >= 0 && p.y >= 0 && p.x <= layer.rect.width && p.y <= layer.rect.height)
        return this.layers.get(layer.id);
    }
    return undefined;
  }
  override draw(ctx: CanvasRenderingContext2D) {
    const hover = this.hover;
    if (hover) {
      const layer = this.modelLayers.find((l) => this.layers.get(l.id) === hover);
      if (layer) {
        ctx.save();
        const project = modelProject(layer.rect, layer.perspective);
        modelPolygon(
          ctx,
          modelCorners({ left: 0, top: 0, width: layer.rect.width, height: layer.rect.height }).map(
            project,
          ),
        );
        ctx.strokeStyle =
          getComputedStyle(ctx.canvas).getPropertyValue("--editor-selection").trim() || "#00c4cc";
        ctx.lineWidth = 2 / this.scale;
        ctx.stroke();
        ctx.restore();
      }
    }
    this.hover = undefined; // Draw projected hover above instead of affine fallback.
    try {
      if (this.projection) drawProjectionControl(ctx, this.scale, this.projection);
      else super.draw(ctx);
    } finally {
      this.hover = hover;
    }
  }
}
export function ModelProjectionRegistration({ control }: { control: ProjectionControl }) {
  const surface = useContext(CanvasContext);
  useLayoutEffect(
    () =>
      surface instanceof ModelCanvasInteraction ? surface.registerProjection(control) : undefined,
    [surface, control],
  );
  return null;
}
