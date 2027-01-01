import { layerBounds } from "../core/interaction.js";
import { snapAlignment, type AlignmentGuide } from "../core/smart-guides.js";
import type { Point } from "../core/types.js";
import type { SceneDocument } from "../core/scene.js";
import {
  createTransformGesture,
  getSelectionControls,
  hoverOutline,
  hitSceneLayer,
  hitSelectionControl,
  type SelectionHandle,
  type GestureModifiers,
} from "./geometry.js";

type Gesture = {
  start: Point;
  handle: SelectionHandle;
  update: ReturnType<typeof createTransformGesture>;
  zoom: number;
  changed: boolean;
};
export interface EditorState {
  scene: SceneDocument;
  selectedIds: readonly string[];
}
export interface EditorControllerOptions {
  smartGuides?: () => boolean;
  onGuides?: (guides: AlignmentGuide[]) => void;
  preserveRatio?: (state: EditorState) => boolean;
  handlesVisible?: () => boolean;
  onChange?: (state: EditorState) => void;
  onCommit?: (scene: SceneDocument) => void;
}
/** Renderer-neutral state; DOM/Canvas adapters only map pointer coordinates and
 * paint the controls. Releasing a gesture outside never clears selection. */
export class EditorController {
  private state: EditorState;
  private hovered?: string;
  get hoverId() {
    return this.hovered;
  }
  get hoverGeometry() {
    const l = this.hovered && this.state.scene.layers.find((item) => item.id === this.hovered);
    return l ? hoverOutline(l) : undefined;
  }
  /** True only when the control layer needs repainting. Never publishes a scene change. */
  hover(point?: Point) {
    const target = point && !this.gesture ? hitSceneLayer(this.state.scene, point) : undefined;
    const id = target && !this.state.selectedIds.includes(target.id) ? target.id : undefined;
    if (this.hovered === id) return false;
    this.hovered = id;
    return true;
  }
  private gesture: Gesture | null = null;
  constructor(
    scene: SceneDocument,
    private readonly options: EditorControllerOptions = {},
  ) {
    this.state = { scene, selectedIds: [] };
  }
  get current() {
    return this.state;
  }
  private publish(state: EditorState) {
    this.hovered = undefined;
    this.state = state;
    this.options.onChange?.(state);
  }
  setScene(scene: SceneDocument) {
    this.gesture = null;
    this.publish({
      scene,
      selectedIds: this.state.selectedIds.filter((id) =>
        scene.layers.some((l) => l.id === id && l.visible !== false && !l.locked),
      ),
    });
  }
  select(ids: readonly string[]) {
    this.publish({
      ...this.state,
      selectedIds: [...new Set(ids)].filter((id) =>
        this.state.scene.layers.some((l) => l.id === id && l.visible !== false && !l.locked),
      ),
    });
  }
  clearSelection() {
    if (!this.gesture && this.state.selectedIds.length) this.select([]);
  }
  pointerDown(point: Point, zoom = 1, multi = false): boolean {
    const controls = getSelectionControls(this.state.scene, this.state.selectedIds, zoom);
    const handle =
      this.options.handlesVisible?.() === false ? null : hitSelectionControl(controls, point, zoom);
    let action = handle;
    if (handle === "move" && this.state.selectedIds.length === 1) {
      const top = hitSceneLayer(this.state.scene, point);
      if (top && !this.state.selectedIds.includes(top.id)) action = null;
    }
    if (!action || (multi && action === "move")) {
      const layer = hitSceneLayer(this.state.scene, point);
      if (!layer) return false;
      if (multi) {
        this.select(
          this.state.selectedIds.includes(layer.id)
            ? this.state.selectedIds.filter((id) => id !== layer.id)
            : [...this.state.selectedIds, layer.id],
        );
        return true;
      }
      this.select([layer.id]);
      action = "move";
    }
    this.gesture = {
      start: point,
      handle: action,
      zoom,
      update: createTransformGesture(this.state.scene, this.state.selectedIds, action, point),
      changed: false,
    };
    return true;
  }
  pointerMove(point: Point, modifiers: GestureModifiers = {}) {
    if (!this.gesture) return;
    if (
      !this.gesture.changed &&
      Math.hypot(point.x - this.gesture.start.x, point.y - this.gesture.start.y) < 0.01
    )
      return;
    this.gesture.changed = true;
    const { handle, update, zoom } = this.gesture;
    let scene = update(point, {
      ...modifiers,
      preserveRatio: this.options.preserveRatio?.(this.state) ?? modifiers.preserveRatio,
    });
    if (handle === "move" && this.options.smartGuides?.()) {
      const selected = this.state.selectedIds;
      const box = getSelectionControls(scene, selected)!;
      const targets = [
        { left: 0, top: 0, right: scene.width, bottom: scene.height },
        ...scene.layers
          .filter((l) => !selected.includes(l.id) && l.visible !== false)
          .map((l) => {
            const b = layerBounds(l);
            return { ...b, right: b.left + b.width, bottom: b.top + b.height };
          }),
      ];
      const xs = Object.values(box.corners).map((p) => p.x),
        ys = Object.values(box.corners).map((p) => p.y);
      const { delta, guides } = snapAlignment(
        {
          left: Math.min(...xs),
          right: Math.max(...xs),
          top: Math.min(...ys),
          bottom: Math.max(...ys),
        },
        targets,
        zoom,
      );
      scene = update({ x: point.x + delta.x, y: point.y + delta.y });
      this.options.onGuides?.(guides);
    }
    this.publish({ ...this.state, scene });
  }
  pointerUp() {
    const changed = this.gesture?.changed;
    this.gesture = null;
    this.options.onGuides?.([]);
    if (changed) this.options.onCommit?.(this.state.scene);
  }
  pointerCancel() {
    this.pointerUp();
  }
  get dragging() {
    return Boolean(this.gesture);
  }
}
