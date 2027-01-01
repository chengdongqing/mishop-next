import type { AlignTypes } from "@pod/enums/layer";
import type {
  IArtwork,
  IArtworkLayer,
  IArtworkTemplate,
  IEditorClipartReposition,
} from "@pod/types/artwork";
import type { TextResizePatch } from "@pod/utils/artwork/text-resize-layout";
import type { BoundingRect, Size } from "@pod/types/common";
import type { AlignmentGuide } from "@pod/components/EditorWorkspace/smart-guide-geometry";
import type { EventEmitter } from "ahooks/lib/useEventEmitter";
import { createStore } from "zustand/vanilla";
import { SnapshotHistory } from "../../contexts/artwork/snapshot-history.ts";

import { defaultEditorSettings, type EditorSettings } from "./editor-settings";
export { defaultEditorSettings, type EditorSettings } from "./editor-settings";
export type LayerEvent = {
  layerId: number;
  data: { personalizeEnabled: boolean };
};
export type EditorEvents = {
  updateEvent$: EventEmitter<void>;
  alignEvent$: EventEmitter<AlignTypes>;
  layerEvent$: EventEmitter<LayerEvent>;
};
export type SelectionSlice = {
  currentLayerId: number | null;
  temporaryLayerGroup: number[];
};
type HistoryData = Pick<IArtwork, "templates" | "plan_config">;
type Edit<T> = (draft: T) => void;
export type EditorActions = {
  editDocument(recipe: Edit<IArtwork>): void;
  editLayers(recipe: Edit<IArtworkLayer[]>, templateId?: number | null): void;
  editLayer(id: number, recipe: Edit<IArtworkLayer>, templateId?: number | null): void;
  setTemplate(id: number | null): void;
  setSelection(selection: Partial<SelectionSlice>): void;
  setZoom(zoom: number): void;
  setReposition(reposition: IEditorClipartReposition | null): void;
  setRect(rect: BoundingRect | null): void;
  updateRect(rect: Partial<BoundingRect>): void;
  previewFinish(finish: InteractionSlice["hoverFinish"]): void;
  setTextResize(patch: TextResizePatch | null): void;
  setGuides(guides: AlignmentGuide[]): void;
  setContainerSize(containerSize?: Size): void;
  updateSettings(settings: Partial<EditorSettings>): void;
  markSaved(json?: string): void;
  undo(): void;
  redo(): void;
  beginGesture(): void;
  endGesture(): void;
  flushHistory(): void;
  reset(artwork: IArtwork | null, layerId?: string): void;
  dispose(): void;
};
export type DocumentSlice = {
  artwork: IArtwork | null;
  artworkJson: string | null;
  currentTemplateId: number | null;
};
export type ViewportSlice = { zoom: number; containerSize?: Size };
export type InteractionSlice = {
  reposition: IEditorClipartReposition | null;
  rect: BoundingRect | null;
  hoverFinish: import("@pod/utils/artwork/material").Finish | "none" | null;
  textResize: TextResizePatch | null;
  guides: AlignmentGuide[];
};
export type HistorySlice = { canUndo: boolean; canRedo: boolean };
export type SettingsSlice = { settings: EditorSettings };
export type EditorState = SelectionSlice &
  DocumentSlice &
  ViewportSlice &
  InteractionSlice &
  HistorySlice &
  SettingsSlice &
  EditorEvents & { actions: EditorActions };
const EMPTY_LAYERS: IArtworkLayer[] = [];
const EMPTY_TEMPLATES: IArtworkTemplate[] = [
  { id: 1, tid: 1, sort: 1, layers: EMPTY_LAYERS, name: "Default template" },
];
export const selectTemplates = (state: EditorState) => state.artwork?.templates ?? EMPTY_TEMPLATES;
export const selectCurrentTemplate = (state: EditorState) =>
  state.artwork?.templates.find((template) => template.id === state.currentTemplateId) ?? null;
export const selectLayers = (state: EditorState) =>
  selectCurrentTemplate(state)?.layers ?? EMPTY_LAYERS;
export const selectCurrentLayer = (state: EditorState) =>
  selectLayers(state).find((layer) => layer.id === state.currentLayerId) ?? null;
export const selectArtworkSize = (state: EditorState) =>
  state.artwork ? { width: state.artwork.width, height: state.artwork.high } : undefined;

// Recipes operate on isolated JSON-like data. Reconcile to keep unchanged
// layer/template references, even when a bulk operation uses a draft array.
// Identity matching by id also preserves memoized children when reordering.
function share<T>(before: T, next: T): T {
  if (Object.is(before, next)) return before;
  if (!next || typeof next !== "object") return next;
  if (!before || typeof before !== "object") return structuredClone(next);
  if (Array.isArray(before) !== Array.isArray(next)) return structuredClone(next);
  if (Array.isArray(before) && Array.isArray(next)) {
    const byId = new Map(
      before
        .filter((item) => item && typeof item === "object" && "id" in item)
        .map((item) => [item.id, item]),
    );
    let unchanged = before.length === next.length;
    const result = next.map((item, index) => {
      const old =
        item && typeof item === "object" && "id" in item ? byId.get(item.id) : before[index];
      const value = share(old, item);
      if (value !== before[index]) unchanged = false;
      return value;
    });
    return (unchanged ? before : result) as T;
  }
  const old = before as Record<string, unknown>;
  const fresh = next as Record<string, unknown>;
  const keys = Object.keys(fresh);
  let unchanged = Object.keys(old).length === keys.length;
  const result = Object.fromEntries(
    keys.map((key) => {
      const value = share(old[key], fresh[key]);
      if (!Object.hasOwn(old, key) || !Object.is(value, old[key])) unchanged = false;
      return [key, value];
    }),
  );
  return (unchanged ? before : result) as T;
}
function freezeDocument<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDocument(child);
    Object.freeze(value);
  }
  return value;
}
function historyData(artwork: IArtwork): HistoryData {
  return { templates: artwork.templates, plan_config: artwork.plan_config };
}
export function createEditorStore(
  events: EditorEvents,
  initialSettings = defaultEditorSettings,
  saveSettings?: (settings: EditorSettings) => void,
) {
  return createStore<EditorState>()((set, get) => {
    const history = new SnapshotHistory<HistoryData, number | null>();
    let historyTimer: ReturnType<typeof setTimeout> | null = null;
    let previewTimer: ReturnType<typeof setTimeout> | null = null;
    let gestureActive = false;
    let lastRecorded: HistoryData | null = null;
    let editing = false;
    function runRecipe<T>(draft: T, recipe: Edit<T>) {
      if (editing) throw new Error("Editor recipe must not dispatch another document edit");
      editing = true;
      try {
        const returned = recipe(draft) as unknown;
        if (returned && typeof (returned as { then?: unknown }).then === "function") {
          // The accidental async continuation only owns a detached draft.
          // Consume any rejection; the caller gets the explicit contract error.
          void Promise.resolve(returned).catch(() => {});
          throw new Error("Editor recipes must be synchronous");
        }
      } finally {
        editing = false;
      }
    }
    const syncHistoryControls = () => {
      const { canUndo, canRedo } = history;
      if (get().canUndo !== canUndo || get().canRedo !== canRedo) set({ canUndo, canRedo });
    };
    const schedulePreview = () => {
      if (previewTimer !== null) clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        previewTimer = null;
        events.updateEvent$.emit();
      }, 500);
    };
    const scheduleHistory = () => {
      if (!gestureActive && historyTimer === null)
        historyTimer = setTimeout(actions.flushHistory, 0);
    };
    const applyArtwork = (artwork: IArtwork) => {
      const prev = get();
      if (prev.artwork === artwork) return;
      const template =
        artwork.templates.find((item) => item.id === prev.currentTemplateId) ??
        artwork.templates[0];
      const sameTemplate = template?.id === prev.currentTemplateId;
      const ids = new Set(template?.layers.map((item) => item.id));
      const group = sameTemplate ? prev.temporaryLayerGroup.filter((id) => ids.has(id)) : [];
      set({
        artwork: freezeDocument(artwork),
        currentTemplateId: template?.id ?? null,
        currentLayerId:
          sameTemplate && ids.has(prev.currentLayerId ?? -1) ? prev.currentLayerId : null,
        temporaryLayerGroup: share(prev.temporaryLayerGroup, group),
      });
      if (
        artwork.templates !== prev.artwork?.templates ||
        artwork.plan_config !== prev.artwork?.plan_config
      ) {
        scheduleHistory();
      }
      schedulePreview();
    };
    const restore = (direction: "undo" | "redo") => {
      const prev = get();
      if (!prev.artwork || prev.reposition) return;
      actions.flushHistory();
      const entry = history[direction]();
      if (!entry) return;
      const artwork = share(prev.artwork, { ...prev.artwork, ...entry.data });
      const template =
        artwork.templates.find((item) => item.id === entry.selection) ?? artwork.templates[0];
      const sameTemplate = prev.currentTemplateId === template?.id;
      const ids = new Set(template?.layers.map((item) => item.id));
      set({
        artwork: freezeDocument(artwork),
        currentTemplateId: template?.id ?? null,
        currentLayerId:
          sameTemplate && ids.has(prev.currentLayerId ?? -1) ? prev.currentLayerId : null,
        temporaryLayerGroup: sameTemplate
          ? prev.temporaryLayerGroup.filter((id) => ids.has(id))
          : [],
        rect: null,
        hoverFinish: null,
        textResize: null,
        guides: [],
        canUndo: history.canUndo,
        canRedo: history.canRedo,
      });
      lastRecorded = historyData(artwork);
      schedulePreview();
    };
    const actions: EditorActions = {
      editDocument(recipe) {
        const { artwork } = get();
        if (!artwork) return;
        const draft = structuredClone(artwork);
        runRecipe(draft, recipe);
        if (get().artwork !== artwork)
          throw new Error("Editor recipe must not dispatch another document edit");
        applyArtwork(share(artwork, draft));
      },
      editLayers(recipe, templateId = get().currentTemplateId) {
        const { artwork } = get();
        const template = artwork?.templates.find((item) => item.id === templateId);
        if (!artwork || !template) return;
        const draft = structuredClone(template.layers);
        runRecipe(draft, recipe);
        if (get().artwork !== artwork)
          throw new Error("Editor recipe must not dispatch another document edit");
        const layers = share(template.layers, draft);
        if (layers !== template.layers)
          applyArtwork({
            ...artwork,
            templates: artwork.templates.map((item) =>
              item === template ? { ...item, layers } : item,
            ),
          });
      },
      editLayer(id, recipe, templateId = get().currentTemplateId) {
        const { artwork } = get();
        const template = artwork?.templates.find((item) => item.id === templateId);
        const layer = template?.layers.find((item) => item.id === id);
        if (!artwork || !template || !layer) return;
        const draft = structuredClone(layer);
        runRecipe(draft, recipe);
        if (get().artwork !== artwork)
          throw new Error("Editor recipe must not dispatch another document edit");
        const next = share(layer, draft);
        if (next !== layer)
          applyArtwork({
            ...artwork,
            templates: artwork.templates.map((item) =>
              item === template
                ? {
                    ...item,
                    layers: template.layers.map((item) => (item === layer ? next : item)),
                  }
                : item,
            ),
          });
      },
      setTemplate(id) {
        if (id === get().currentTemplateId) return;
        actions.flushHistory();
        set({
          currentTemplateId: id,
          currentLayerId: null,
          temporaryLayerGroup: [],
          reposition: null,
          rect: null,
          hoverFinish: null,
          textResize: null,
          guides: [],
        });
        // A template switch updates the history selection, not the document.
        actions.flushHistory();
        schedulePreview();
      },
      setSelection(selection) {
        const prev = get();
        const next = {
          ...selection,
          ...(selection.temporaryLayerGroup && {
            temporaryLayerGroup: share(prev.temporaryLayerGroup, selection.temporaryLayerGroup),
          }),
        };
        if (
          Object.entries(next).some(([key, value]) => prev[key as keyof SelectionSlice] !== value)
        ) {
          const selectionChanged =
            (next.currentLayerId !== undefined && next.currentLayerId !== prev.currentLayerId) ||
            (next.temporaryLayerGroup !== undefined &&
              next.temporaryLayerGroup !== prev.temporaryLayerGroup);
          set(
            selectionChanged
              ? {
                  ...next,
                  rect: null,
                  hoverFinish: null,
                  textResize: null,
                  reposition: null,
                  guides: [],
                }
              : next,
          );
        }
      },
      setZoom(zoom) {
        if (Number.isFinite(zoom) && zoom > 0 && zoom !== get().zoom) set({ zoom });
      },
      setReposition(reposition) {
        set({ reposition });
      },
      setRect(rect) {
        set({ rect });
      },
      updateRect(rect) {
        const previous = get().rect;
        if (previous) set({ rect: { ...previous, ...rect } });
      },
      previewFinish(hoverFinish) {
        set({ hoverFinish });
      },
      setTextResize(patch) {
        set(patch ? { textResize: patch, rect: patch.rect } : { textResize: null });
      },
      setGuides(guides) {
        const next = share(get().guides, guides);
        if (next !== get().guides) set({ guides: next });
      },
      setContainerSize(containerSize) {
        const next = share(get().containerSize, containerSize);
        if (next !== get().containerSize) set({ containerSize: next });
      },
      updateSettings(settings) {
        const next = share(get().settings, { ...get().settings, ...settings });
        if (next !== get().settings) {
          set({ settings: next });
          saveSettings?.(next);
        }
      },
      markSaved(json) {
        set({ artworkJson: json ?? JSON.stringify(get().artwork) });
      },
      undo() {
        restore("undo");
      },
      redo() {
        restore("redo");
      },
      beginGesture() {
        actions.flushHistory();
        gestureActive = true;
      },
      endGesture() {
        gestureActive = false;
        scheduleHistory();
      },
      flushHistory() {
        if (historyTimer !== null) clearTimeout(historyTimer);
        historyTimer = null;
        const { artwork, currentTemplateId } = get();
        if (artwork) {
          if (
            lastRecorded?.templates === artwork.templates &&
            lastRecorded?.plan_config === artwork.plan_config
          ) {
            history.updateSelection(currentTemplateId);
          } else {
            lastRecorded = historyData(artwork);
            history.record(lastRecorded, currentTemplateId);
          }
        }
        syncHistoryControls();
      },
      reset(artwork, layerId) {
        actions.dispose();
        const selected =
          artwork?.templates.find((item) =>
            item.layers.some((layer) => layer.id === Number(layerId)),
          ) ?? artwork?.templates[0];
        const loaded = artwork ? freezeDocument(structuredClone(artwork)) : null;
        lastRecorded = loaded ? historyData(loaded) : null;
        if (lastRecorded) history.reset(lastRecorded, selected?.id ?? null);
        set({
          artwork: loaded,
          artworkJson: artwork ? JSON.stringify(artwork) : null,
          currentTemplateId: selected?.id ?? null,
          currentLayerId: selected?.layers.find((item) => item.id === Number(layerId))?.id ?? null,
          temporaryLayerGroup: [],
          reposition: null,
          rect: null,
          hoverFinish: null,
          textResize: null,
          guides: [],
          canUndo: false,
          canRedo: false,
          zoom: 1,
        });
        schedulePreview();
      },
      dispose() {
        if (historyTimer !== null) clearTimeout(historyTimer);
        if (previewTimer !== null) clearTimeout(previewTimer);
        historyTimer = previewTimer = null;
        gestureActive = false;
      },
    };
    return {
      ...events,
      actions,
      artwork: null,
      artworkJson: null,
      currentTemplateId: null,
      currentLayerId: null,
      temporaryLayerGroup: [],
      zoom: 1,
      reposition: null,
      rect: null,
      hoverFinish: null,
      textResize: null,
      guides: [],
      settings: { ...initialSettings },
      canUndo: false,
      canRedo: false,
    };
  });
}
export type EditorStore = ReturnType<typeof createEditorStore>;
