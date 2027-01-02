import { SnapshotHistory } from "@pod/contexts/artwork/snapshot-history";
import type { ICampaignLayer } from "@pod/types/campaign";

export type ModelHistoryDocument = { layers: ICampaignLayer[]; backgroundColor?: string };
export type ModelHistoryState = ModelHistoryDocument & { currentLayerId: number | null };
type HistoryControls = { canUndo: boolean; canRedo: boolean };

/** A model-specific adapter over the design editor's bounded snapshot history.
 * UI-only editing modes and view settings never enter document snapshots. */
function documentSnapshot(state: ModelHistoryState): ModelHistoryDocument {
  return {
    backgroundColor: state.backgroundColor,
    layers: state.layers.map((layer) => {
      const saved = { ...layer };
      delete saved.mask_editing;
      delete saved.sample_editing;
      delete saved.perspective_editing;
      saved.opacity = layer.opacity ?? 1;
      // Recreated geometry can carry different object-key ordering with
      // identical values. Canonicalize it so no-op interactions never push.
      return canonical(saved) as ICampaignLayer;
    }),
  };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, canonical(record[key])]),
    );
  }
  return value;
}

export function createModelHistory(
  read: () => ModelHistoryState,
  restore: (document: ModelHistoryDocument, selection: number | null) => void,
  notify: (controls: HistoryControls) => void,
  limit = 100,
) {
  const history = new SnapshotHistory<ModelHistoryDocument, number | null>(limit);
  const initial = read();
  history.reset(documentSnapshot(initial), initial.currentLayerId);
  let gesture = false;
  function sync() {
    notify({ canUndo: history.canUndo && !gesture, canRedo: history.canRedo && !gesture });
  }
  function beginGesture() {
    if (gesture) return;
    history.updateSelection(read().currentLayerId);
    gesture = true;
    sync();
  }
  function endGesture() {
    if (!gesture) return;
    gesture = false;
    const state = read();
    history.record(documentSnapshot(state), state.currentLayerId);
    sync();
  }
  function edit(recipe: () => void) {
    // Synchronous discrete actions always form one history entry.
    endGesture();
    beginGesture();
    try {
      recipe();
    } finally {
      endGesture();
    }
  }
  function move(direction: "undo" | "redo") {
    // Never restore over an in-progress pointer interaction.
    if (gesture) return;
    history.updateSelection(read().currentLayerId);
    const entry = history[direction]();
    if (entry) restore(entry.data, entry.selection);
    sync();
  }
  return {
    beginGesture,
    endGesture,
    edit,
    undo: () => move("undo"),
    redo: () => move("redo"),
  };
}
