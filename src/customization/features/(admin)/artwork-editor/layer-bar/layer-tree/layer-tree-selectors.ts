import { selectLayers, type EditorState } from "@pod/stores/artwork/editor-store";
import type { TreeLayer } from "./types";

// Store selection arrays are immutable. Build membership once per actual group
// revision, not once per row (particularly important for Ctrl+A on large art).
const groupMembership = new WeakMap<readonly number[], ReadonlySet<number>>();
export function isLayerSelected(
  state: Pick<EditorState, "currentLayerId" | "temporaryLayerGroup">,
  id: number,
): boolean {
  if (state.currentLayerId === id) return true;
  const group = state.temporaryLayerGroup;
  if (!group.length) return false;
  let selected = groupMembership.get(group);
  if (!selected) {
    selected = new Set(group);
    groupMembership.set(group, selected);
  }
  return selected.has(id);
}

/** The list owns metadata only, never subscribes to layer geometry or selection.
 * Reuse array/row identity when immutable document updates preserve metadata. */
export function createTreeMetadataSelector() {
  let previous: TreeLayer[] = [];
  let previousSource: ReturnType<typeof selectLayers> | undefined;
  return (state: EditorState): TreeLayer[] => {
    const source = selectLayers(state);
    if (source === previousSource) return previous;
    previousSource = source;
    const byId = new Map(previous.map((layer) => [layer.id, layer]));
    const next = source.map(
      ({ id, layer_id, type, title, pid, selectable, visible, collapsed, url }) => {
        const row = { id, layer_id, type, title, pid, selectable, visible, collapsed, url };
        const old = byId.get(id);
        return old &&
          Object.keys(row).every((key) =>
            Object.is(row[key as keyof TreeLayer], old[key as keyof TreeLayer]),
          )
          ? old
          : row;
      },
    );
    if (next.length === previous.length && next.every((item, index) => item === previous[index]))
      return previous;
    return (previous = next);
  };
}
