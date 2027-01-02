import { useContext, useLayoutEffect } from "react";
import { CanvasContext, CanvasInteraction } from "@pod/components/ArtworkCanvas/interaction";
import {
  createLayerPointerMapper,
  updateMaskGeometry,
  sceneToLayer,
  updateMockupBend,
  mockupProjectedBoundary,
  type CurveHandle,
} from "render-lattice/core";
import {
  hitProjectionControl,
  hitCurveControl,
  drawCurveControls,
  projectionCursor,
  updatePerspectiveCorner,
  drawProjectionControls,
  drawLayerHover,
} from "render-lattice/editor";
import type { BoundingRect, Point } from "@pod/types/common";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import { modelControlLayer, type ProjectionControl } from "./model-control-paint";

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
        box: modelControlLayer(layer.rect, layer.perspective),
        cursor: "pointer",
        start: () => {},
        click: () => layer.select(),
      });
    // Handle layer hits with the inverse homography, never an unwarped AABB.
    this.order = [];
    this.invalidateControls();
  }
  registerProjection(control: ProjectionControl) {
    this.projection = control;
    this.invalidateControls();
    return () => {
      if (this.projection === control) {
        this.projection = undefined;
        this.invalidateControls();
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
  private gesture(
    event: Input,
    control: ProjectionControl,
    direction?: "tr" | "br" | "bl" | "tl" | CurveHandle,
  ) {
    const canvas = this.element;
    if (!canvas) return;
    this.endGesture?.();
    const origin = this.canvasOrigin(canvas);
    const isCurve = direction === "bendTop" || direction === "bendBottom";
    const toLocal = createLayerPointerMapper(
      control.rect,
      this.scale,
      origin,
      control.mode === "mask"
        ? control.perspective
        : isCurve
          ? { ...control.perspective, curvature: 0 }
          : undefined,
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
      else if (direction === "bendTop" || direction === "bendBottom") {
        const next = updateMockupBend(control.perspective, control.rect.height, direction, delta.y);
        try {
          mockupProjectedBoundary(control.rect.width, control.rect.height, next);
          control.onChange(next);
        } catch {}
      } else if (direction) {
        const next = updatePerspectiveCorner(control.perspective, control.rect, direction, delta);
        if (next) control.onChange(next);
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
      const model = modelControlLayer(control.rect, control.perspective);
      const curve =
        control.mode === "perspective" ? hitCurveControl(model, point, this.scale) : undefined;
      if (curve)
        return { cursor: "ns-resize", start: (e: Input) => this.gesture(e, control, curve) };
      const target = hitProjectionControl(
        model,
        control.mode,
        point,
        this.scale,
        control.mode === "mask" ? control.mask : undefined,
      );
      if (target)
        return {
          cursor: projectionCursor(control.mode, target),
          start: (e: Input) => this.gesture(e, control, target === "move" ? undefined : target),
        };
    } else {
      const rectTarget = super.hit(point);
      if (rectTarget) return rectTarget;
    }
    for (const layer of this.modelLayers) {
      const p = sceneToLayer(point, modelControlLayer(layer.rect, layer.perspective));
      if (p.x >= 0 && p.y >= 0 && p.x <= layer.rect.width && p.y <= layer.rect.height)
        return this.layers.get(layer.id);
    }
    return undefined;
  }
  override draw(ctx: CanvasRenderingContext2D) {
    if (!this.projection) return super.draw(ctx);
    // Projected native controls and hover share RenderLattice homography geometry.
    if (this.hover && [...this.layers.values()].includes(this.hover))
      drawLayerHover(ctx, this.hover.box, this.scale);
    const control = this.projection;
    const layer = modelControlLayer(control.rect, control.perspective);
    if (control.mode === "perspective") drawCurveControls(ctx, layer, this.scale);
    drawProjectionControls(
      ctx,
      layer,
      control.mode,
      this.scale,
      control.mode === "mask" ? control.mask : undefined,
      control.mode === "mask" && control.highlight,
    );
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
