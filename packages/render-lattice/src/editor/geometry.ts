import { controlTokens as t } from "./visual.js";
export interface GestureModifiers {
  shiftKey?: boolean;
  altKey?: boolean;
  preserveRatio?: boolean;
}
import { findLayer, type Layer, type SceneDocument } from "../core/scene.js";
import type { BoundingRect, Point } from "../core/types.js";
import { normalizeMask } from "../core/mask.js";
import { layerToScene, sceneToLayer } from "../core/interaction.js";

export type Corner = "nw" | "ne" | "se" | "sw";
export type SelectionHandle = Corner | "rotate" | "move";
export interface SelectionControls {
  corners: Record<Corner, Point>;
  rotate: Point;
  center: Point;
  width: number;
  height: number;
  rotation: number;
  ids: readonly string[];
}
const names: Corner[] = ["nw", "ne", "se", "sw"];
const radians = (degrees: number) => (degrees * Math.PI) / 180;
export function rotatePoint(point: Point, angle: number): Point {
  const a = radians(angle),
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c };
}

export interface ResizeRectOptions {
  minWidth: number;
  minHeight: number;
  aspectRatio?: number | boolean;
  symmetric?: boolean;
}
export type ResizeDirection = Corner | "n" | "s" | "e" | "w";
/** Pointer delta is already in scene units. Preserve the historical single
 * rect anchor/rounded geometry, including corner ratio priority and Alt symmetry. */
export function resizeRectByDelta(
  rect: BoundingRect,
  handle: ResizeDirection,
  delta: Point,
  options: ResizeRectOptions,
): BoundingRect {
  const d = rotatePoint(delta, -rect.angle),
    s = options.symmetric ? 2 : 1;
  let dw = handle.includes("w") ? -d.x * s : handle.includes("e") ? d.x * s : 0;
  let dh = handle.includes("n") ? -d.y * s : handle.includes("s") ? d.y * s : 0;
  const horizontal = /[we]/.test(handle),
    vertical = /[ns]/.test(handle);
  const a = options.aspectRatio,
    ratio = typeof a === "number" ? a : rect.width / rect.height;
  if (a) {
    if (horizontal) dh = dw / ratio;
    if (vertical) dw = dh * ratio;
  }
  let width = Math.abs(rect.width + dw),
    height = Math.abs(rect.height + dh);
  if (a) {
    if (horizontal) height = width / ratio;
    if (vertical) width = height * ratio;
  }
  if (width < options.minWidth) {
    width = options.minWidth;
    dw = width - rect.width;
    if (a) {
      height = width / ratio;
      dh = dw / ratio;
    }
  }
  if (height < options.minHeight) {
    height = options.minHeight;
    dh = height - rect.height;
    if (a) {
      width = height * ratio;
      dw = dh * ratio;
    }
  }
  const offset = options.symmetric
    ? { x: 0, y: 0 }
    : rotatePoint(
        {
          x: handle.includes("w") ? -dw / 2 : handle.includes("e") ? dw / 2 : 0,
          y: handle.includes("n") ? -dh / 2 : handle.includes("s") ? dh / 2 : 0,
        },
        rect.angle,
      );
  return {
    ...rect,
    left: Math.round(rect.left + rect.width / 2 + offset.x - width / 2),
    top: Math.round(rect.top + rect.height / 2 + offset.y - height / 2),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}
function sub(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y };
}
function layerCorners(layer: Layer): Point[] {
  const planar = { ...layer, perspective: undefined };
  return [
    { x: 0, y: 0 },
    { x: layer.width, y: 0 },
    { x: layer.width, y: layer.height },
    { x: 0, y: layer.height },
  ].map((p) => layerToScene(p, planar));
}

function selectionLayers(scene: SceneDocument, ids: readonly string[]): Layer[] {
  // Groups are atomic editor targets; do not transform both a selected group
  // and its selected child. Nested content is authored in group-local space.
  return scene.layers.filter(
    (layer) => ids.includes(layer.id) && layer.visible !== false && !layer.locked,
  );
}
export function getSelectionControls(
  scene: SceneDocument,
  selectedIds: readonly string[],
  zoom = 1,
): SelectionControls | null {
  const layers = selectionLayers(scene, selectedIds);
  if (!layers.length) return null;
  let center: Point, width: number, height: number, rotation: number;
  if (layers.length === 1) {
    const layer = layers[0];
    const points = layerCorners(layer);
    center = layerToScene(
      { x: layer.width / 2, y: layer.height / 2 },
      { ...layer, perspective: undefined },
    );
    width = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
    height = Math.hypot(points[2].x - points[1].x, points[2].y - points[1].y);
    rotation = layer.rotation ?? 0;
    if (layer.affine || layer.skewX || layer.skewY || layer.pivot)
      rotation = (Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180) / Math.PI;
  } else {
    const corners = layers.flatMap(layerCorners);
    const x = Math.min(...corners.map((p) => p.x)),
      y = Math.min(...corners.map((p) => p.y));
    width = Math.max(...corners.map((p) => p.x)) - x;
    height = Math.max(...corners.map((p) => p.y)) - y;
    center = { x: x + width / 2, y: y + height / 2 };
    rotation = 0;
  }
  const corners = Object.fromEntries(
    names.map((name, i) => [
      name,
      add(
        center,
        rotatePoint(
          [
            { x: -width / 2, y: -height / 2 },
            { x: width / 2, y: -height / 2 },
            { x: width / 2, y: height / 2 },
            { x: -width / 2, y: height / 2 },
          ][i],
          rotation,
        ),
      ),
    ]),
  ) as Record<Corner, Point>;
  return {
    corners,
    center,
    width,
    height,
    rotation,
    rotate: add(
      center,
      rotatePoint({ x: 0, y: -height / 2 - t.offset / Math.max(0.001, zoom) }, rotation),
    ),
    ids: layers.map((layer) => layer.id),
  };
}
export function hitSelectionControl(
  controls: SelectionControls | null,
  point: Point,
  zoom = 1,
): SelectionHandle | null {
  if (!controls) return null;
  const near = (p: Point, r: number) => Math.hypot(point.x - p.x, point.y - p.y) * zoom <= r;
  if (near(controls.rotate, t.rotation + t.hitPadding)) return "rotate";
  for (const key of names) if (near(controls.corners[key], t.corner + t.hitPadding)) return key;
  const p = rotatePoint(sub(point, controls.center), -controls.rotation);
  return Math.abs(p.x) <= controls.width / 2 && Math.abs(p.y) <= controls.height / 2
    ? "move"
    : null;
}
/** Project the editable local box, matching the selection stroke in screen space. */
export function hoverOutline(layer: Layer) {
  const mask = "mask" in layer ? layer.mask : undefined;
  const {
    left: x,
    top: y,
    width: w,
    height: h,
  } = normalizeMask(mask?.invert ? undefined : mask?.rect, layer);
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ].map((p) => layerToScene(p, layer));
}
function insideLayer(layer: Layer, local: Point) {
  if (local.x < 0 || local.y < 0 || local.x > layer.width || local.y > layer.height) return false;
  const mask = "mask" in layer ? layer.mask : undefined;
  if (!mask) return true;
  const b = normalizeMask(mask.rect, layer);
  const x = ((local.x - b.left) / b.width) * 2 - 1,
    y = ((local.y - b.top) / b.height) * 2 - 1;
  const inside =
    mask.shape === "circle" || mask.shape === "ellipse"
      ? x * x + y * y <= 1
      : Math.max(Math.abs(x), Math.abs(y)) <= 1;
  return mask.invert ? !inside : inside;
}
export function hitSceneLayer(scene: SceneDocument, point: Point): Layer | undefined {
  for (let index = scene.layers.length - 1; index >= 0; index--) {
    const layer = scene.layers[index];
    if (layer.visible === false || layer.locked || layer.opacity === 0) continue;
    if (layer.scaleX === 0 || layer.scaleY === 0) continue;
    const local = sceneToLayer(point, layer);
    if (local.x >= 0 && local.x <= layer.width && local.y >= 0 && local.y <= layer.height)
      return layer;
  }
}
function normalizeAngle(value: number) {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}
/** Compute from the immutable pointer-down scene, never accumulated rounded deltas. */
export function createTransformGesture(
  scene: SceneDocument,
  ids: readonly string[],
  handle: SelectionHandle,
  start: Point,
): (point: Point, modifiers?: GestureModifiers) => SceneDocument {
  const selection = getSelectionControls(scene, ids);
  const originals = selectionLayers(scene, ids);
  if (!selection) return () => scene;
  return (point, modifiers = {}) => {
    const delta = sub(point, start);
    const updates = new Map<string, Partial<Layer>>();
    if (handle === "move") {
      for (const layer of originals)
        updates.set(layer.id, { x: layer.x + delta.x, y: layer.y + delta.y });
    } else if (handle === "rotate") {
      const a = Math.atan2(start.y - selection.center.y, start.x - selection.center.x);
      const b = Math.atan2(point.y - selection.center.y, point.x - selection.center.x);
      const degrees = ((b - a) * 180) / Math.PI;
      for (const layer of originals) {
        const center = add(
          selection.center,
          rotatePoint(
            sub({ x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 }, selection.center),
            degrees,
          ),
        );
        updates.set(layer.id, {
          x: center.x - layer.width / 2,
          y: center.y - layer.height / 2,
          rotation: normalizeAngle(Math.round((layer.rotation ?? 0) + degrees)),
        });
      }
    } else {
      // Use the same signed pointer geometry as legacy-compatible rect controls.
      // Positive sizes and a shifted center let the handle cross its anchor without
      // mirroring the content. Pointer-down coordinates remain immutable.
      const min = modifiers.preserveRatio === undefined ? 1 : 10;
      const rect = resizeRectByDelta(
        {
          left: selection.center.x - selection.width / 2,
          top: selection.center.y - selection.height / 2,
          width: selection.width,
          height: selection.height,
          angle: selection.rotation,
        },
        handle,
        delta,
        {
          minWidth: min,
          minHeight: min,
          aspectRatio: !!(modifiers.preserveRatio || modifiers.shiftKey),
          symmetric: modifiers.altKey,
        },
      );
      const fx = rect.width / Math.max(1, selection.width);
      const fy = rect.height / Math.max(1, selection.height);
      const nextCenter = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      for (const layer of originals) {
        const offset = rotatePoint(
          sub({ x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 }, selection.center),
          -selection.rotation,
        );
        const center = add(
          nextCenter,
          rotatePoint({ x: offset.x * fx, y: offset.y * fy }, selection.rotation),
        );
        // Keep child coordinates and warp destinations in their original local frame.
        if (layer.type === "group" || layer.perspective) {
          updates.set(layer.id, {
            x: center.x - layer.width / 2,
            y: center.y - layer.height / 2,
            scaleX: (layer.scaleX ?? 1) * fx,
            scaleY: (layer.scaleY ?? 1) * fy,
          });
          continue;
        }
        const nextWidth = Math.max(1, layer.width * fx),
          nextHeight = Math.max(1, layer.height * fy);
        updates.set(layer.id, {
          x: center.x - nextWidth / 2,
          y: center.y - nextHeight / 2,
          ...(layer.type === "text" && (modifiers.preserveRatio || modifiers.shiftKey)
            ? {
                fontSize: (layer.fontSize ?? 32) * fx,
                letterSpacing: (layer.letterSpacing ?? 0) * fx,
                curve: layer.curve
                  ? { ...layer.curve, radius: layer.curve.radius * fx }
                  : undefined,
              }
            : {}),
          width: nextWidth,
          height: nextHeight,
        });
      }
    }
    return {
      ...scene,
      layers: scene.layers.map((layer) =>
        updates.has(layer.id) ? ({ ...layer, ...updates.get(layer.id) } as Layer) : layer,
      ),
    };
  };
}
export function selectedLayer(scene: SceneDocument, id: string) {
  return findLayer(scene, id);
}
