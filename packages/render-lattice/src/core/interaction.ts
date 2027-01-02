import type { Layer, SceneDocument } from "./scene.js";
import { findLayer } from "./scene.js";
import type { Point, Size, Position } from "./types.js";
import { applyAffine, inverseAffine, layerAffine } from "./affine.js";
import { inverseMockupHomography, mockupHomography, projectMockupPoint, projectSurfaceLocal, inverseSurfaceLocal, hasMockupBend, mockupBoundary } from "./perspective.js";

export interface Viewport {
  zoom: number;
  origin: Point;
  size: Size;
}
export type EditIntent =
  | { type: "move"; id: string; x: number; y: number }
  | { type: "resize"; id: string; width: number; height: number; x?: number; y?: number }
  | { type: "rotate"; id: string; rotation: number }
  | { type: "patch"; id: string; changes: Partial<Layer> }
  | { type: "insert"; layer: Layer; index?: number }
  | { type: "remove"; id: string }
  | { type: "reorder"; id: string; index: number }
  | { type: "group"; ids: string[]; id: string; name?: string }
  | { type: "ungroup"; id: string }
  | { type: "visibility"; id: string; visible: boolean }
  | { type: "lock"; id: string; locked: boolean }
  | { type: "opacity"; id: string; opacity: number };
export function sceneToViewport(point: Point, viewport: Viewport): Point {
  return {
    x: point.x * viewport.zoom + viewport.origin.x,
    y: point.y * viewport.zoom + viewport.origin.y,
  };
}
export function viewportToScene(point: Point, viewport: Viewport): Point {
  return {
    x: (point.x - viewport.origin.x) / viewport.zoom,
    y: (point.y - viewport.origin.y) / viewport.zoom,
  };
}
/** Keep the scene position under a pointer fixed during zoom. */
export function zoomAt(viewport: Viewport, zoom: number, anchor: Point): Viewport {
  if (!Number.isFinite(zoom) || zoom <= 0) return viewport;
  const world = viewportToScene(anchor, viewport);
  return {
    ...viewport,
    zoom,
    origin: { x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom },
  };
}
/** Exact inverse rotation and perspective for local-layer hit testing. */
export function sceneToLayer(point: Point, layer: Layer): Point {
  let local: Point;
  try {
    local = applyAffine(inverseAffine(layerAffine(layer)), point);
  } catch {
    return { x: Infinity, y: Infinity };
  }
  if (layer.perspective) {
    try {
      const mapped = projectMockupPoint(
        inverseMockupHomography(mockupHomography(layer.width, layer.height, layer.perspective)),
        local,
      );
      return inverseSurfaceLocal(mapped,layer.width,layer.height,layer.perspective);
    } catch {
      /* Degenerate layers must not crash interaction. */
    }
  }
  return local;
}
export function hitTest(
  scene: SceneDocument,
  point: Point,
  includeLocked = false,
): Layer | undefined {
  function search(layers: readonly Layer[], p: Point): Layer | undefined {
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (layer.visible === false || (!includeLocked && layer.locked)) continue;
      const local = sceneToLayer(p, layer);
      if (layer.type === "group") {
        const child = search(layer.layers, local);
        if (child) return child;
      }
      if (local.x >= 0 && local.y >= 0 && local.x <= layer.width && local.y <= layer.height)
        return layer;
    }
    return undefined;
  }
  return search(scene.layers, point);
}
/** Pure immutable layer editing. Host apps own undo/redo and persistence. */
export function applyEditIntent(scene: SceneDocument, intent: EditIntent): SceneDocument {
  if (intent.type === "group") {
    if (findLayer(scene, intent.id)) throw Error(`Duplicate group ID: ${intent.id}`);
    const selected = new Set(intent.ids);
    if (!selected.size) return scene;
    let grouped = false;
    const groupLayers = (layers: readonly Layer[]): Layer[] => {
      const members = layers.filter((l) => selected.has(l.id));
      if (members.length === selected.size) {
        grouped = true;
        const bounds = members.map(layerBounds);
        const left = Math.min(...bounds.map((l) => l.left)),
          top = Math.min(...bounds.map((l) => l.top));
        const right = Math.max(...bounds.map((l) => l.left + l.width)),
          bottom = Math.max(...bounds.map((l) => l.top + l.height));
        const group: Layer = {
          type: "group",
          id: intent.id,
          name: intent.name,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
          layers: members.map((l) => ({ ...l, x: l.x - left, y: l.y - top })),
        };
        const result: Layer[] = [];
        let added = false;
        for (const layer of layers) {
          if (selected.has(layer.id)) {
            if (!added) {
              result.push(group);
              added = true;
            }
          } else result.push(layer);
        }
        return result;
      }
      return layers.map((l) => (l.type === "group" ? { ...l, layers: groupLayers(l.layers) } : l));
    };
    const layers = groupLayers(scene.layers);
    if (!grouped) throw Error("Group members must share the same parent");
    return { ...scene, layers };
  }
  if (intent.type === "insert") {
    if (findLayer(scene, intent.layer.id)) throw Error(`Duplicate layer ID: ${intent.layer.id}`);
    const layers = [...scene.layers];
    layers.splice(
      Math.max(0, Math.min(layers.length, intent.index ?? layers.length)),
      0,
      intent.layer,
    );
    return { ...scene, layers };
  }
  const patchLayers = (layers: readonly Layer[]): Layer[] => {
    const idx = layers.findIndex((l) => l.id === intent.id);
    if (idx >= 0 && intent.type === "reorder") {
      const next = [...layers];
      const [layer] = next.splice(idx, 1);
      next.splice(Math.max(0, Math.min(next.length, intent.index)), 0, layer);
      return next;
    }
    const output: Layer[] = [];
    for (const layer of layers) {
      if (layer.id !== intent.id) {
        output.push(
          layer.type === "group" ? { ...layer, layers: patchLayers(layer.layers) } : layer,
        );
        continue;
      }
      if (intent.type === "remove") continue;
      if (intent.type === "ungroup") {
        if (layer.type !== "group") {
          output.push(layer);
          continue;
        }
        // A transformed group can be flattened only when doing so does not introduce shear,
        // change a projective mask, or alter group alpha compositing.
        if (
          layer.mask ||
          layer.perspective ||
          layer.affine ||
          layer.pivot ||
          layer.skewX ||
          layer.skewY ||
          layer.shadow ||
          (layer.opacity ?? 1) !== 1 ||
          (layer.scaleX ?? 1) !== 1 ||
          (layer.scaleY ?? 1) !== 1
        )
          throw Error("Reset group effects and scale before ungrouping without visual changes");
        const radians = ((layer.rotation ?? 0) * Math.PI) / 180,
          cos = Math.cos(radians),
          sin = Math.sin(radians);
        for (const child of layer.layers) {
          const x = child.x + child.width / 2 - layer.width / 2,
            y = child.y + child.height / 2 - layer.height / 2;
          output.push({
            ...child,
            x: layer.x + layer.width / 2 + x * cos - y * sin - child.width / 2,
            y: layer.y + layer.height / 2 + x * sin + y * cos - child.height / 2,
            rotation: (child.rotation ?? 0) + (layer.rotation ?? 0),
            visible: layer.visible === false ? false : child.visible,
            locked: layer.locked ? true : child.locked,
          });
        }
        continue;
      }
      if (intent.type === "move") output.push({ ...layer, x: intent.x, y: intent.y });
      else if (intent.type === "resize")
        output.push({
          ...layer,
          width: intent.width,
          height: intent.height,
          x: intent.x ?? layer.x,
          y: intent.y ?? layer.y,
        });
      else if (intent.type === "rotate") output.push({ ...layer, rotation: intent.rotation });
      else if (intent.type === "visibility") output.push({ ...layer, visible: intent.visible });
      else if (intent.type === "lock") output.push({ ...layer, locked: intent.locked });
      else if (intent.type === "opacity") {
        if (!Number.isFinite(intent.opacity)) throw Error("Opacity must be finite");
        output.push({ ...layer, opacity: Math.max(0, Math.min(1, intent.opacity)) });
      } else if (intent.type === "patch")
        output.push({ ...layer, ...intent.changes, id: layer.id, type: layer.type } as Layer);
      else output.push(layer);
    }
    return output;
  };
  return { ...scene, layers: patchLayers(scene.layers) };
}

/** Project local geometry to its parent coordinates, matching visible layer transforms. */
export function layerToScene(point: Point, layer: Layer): Point {
  let local = point;
  if (layer.perspective) {
    try {
      local = projectMockupPoint(
        mockupHomography(layer.width, layer.height, layer.perspective),
        projectSurfaceLocal(local,layer.width,layer.height,layer.perspective),
      );
    } catch {
      /* Invalid perspective falls back to planar geometry. */
    }
  }
  return applyAffine(layerAffine(layer), local);
}
export function layerBounds(layer: Layer): Position {
  const corners = mockupBoundary(layer.width,layer.height,layer.perspective&&hasMockupBend(layer.perspective)?64:1).map(p=>layerToScene(p,layer));
  const left = Math.min(...corners.map((p) => p.x)),
    top = Math.min(...corners.map((p) => p.y));
  return {
    left,
    top,
    width: Math.max(...corners.map((p) => p.x)) - left,
    height: Math.max(...corners.map((p) => p.y)) - top,
  };
}
/** Selection state is held by the host and never written into an authored document. */
export type SelectionMode = "replace" | "add" | "toggle" | "subtract";
export function updateSelection(
  current: readonly string[],
  ids: readonly string[],
  mode: SelectionMode = "replace",
): string[] {
  if (mode === "replace") return [...new Set(ids)];
  const result = new Set(current);
  for (const id of ids) {
    if (mode === "subtract" || (mode === "toggle" && result.has(id))) result.delete(id);
    else result.add(id);
  }
  return [...result];
}
/** Select top-level layers intersecting a rectangle; groups are atomic for marquee selection. */
export function marqueeSelection(
  scene: SceneDocument,
  rect: Position,
  containment = false,
): string[] {
  const left = rect.left,
    top = rect.top,
    right = left + rect.width,
    bottom = top + rect.height;
  return scene.layers
    .filter((layer) => {
      if (layer.visible === false || layer.locked) return false;
      const bounds = layerBounds(layer),
        br = bounds.left + bounds.width,
        bb = bounds.top + bounds.height;
      return containment
        ? bounds.left >= left && bounds.top >= top && br <= right && bb <= bottom
        : bounds.left <= right && bounds.top <= bottom && br >= left && bb >= top;
    })
    .map((layer) => layer.id);
}
export interface EditHistory {
  readonly past: readonly SceneDocument[];
  readonly present: SceneDocument;
  readonly future: readonly SceneDocument[];
}
export function createHistory(scene: SceneDocument): EditHistory {
  return { past: [], present: scene, future: [] };
}
/** Batch a gesture into one undo step; no user document gets mutated. */
export function commitIntents(
  history: EditHistory,
  intents: readonly EditIntent[],
  limit = 100,
): EditHistory {
  if (!intents.length) return history;
  const present = intents.reduce(applyEditIntent, history.present);
  return {
    past: [...history.past, history.present].slice(-Math.max(1, limit)),
    present,
    future: [],
  };
}
export function undo(history: EditHistory): EditHistory {
  if (!history.past.length) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1)!,
    future: [history.present, ...history.future],
  };
}
export function redo(history: EditHistory): EditHistory {
  if (!history.future.length) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1),
  };
}
