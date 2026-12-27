import { expect, it } from "vite-plus/test";
import type { EditorState } from "@pod/stores/artwork/editor-store";
import type { IArtworkLayer } from "@pod/types/artwork";
import { createTreeMetadataSelector, isLayerSelected } from "./layer-tree-selectors";
const rows = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  layer_id: i + 1,
  title: `Layer ${i + 1}`,
  pid: 0,
  type: "color",
  selectable: true,
  visible: true,
  tools: { left: i },
  property: {},
})) as unknown as IArtworkLayer[];
const state = (
  layers: IArtworkLayer[],
  currentLayerId: number | null,
  temporaryLayerGroup: number[] = [],
) =>
  ({
    artwork: { templates: [{ id: 1, layers }] },
    currentTemplateId: 1,
    currentLayerId,
    temporaryLayerGroup,
  }) as unknown as EditorState;
it("retains tree metadata identity on selection/geometry; only changed metadata row gets new reference", () => {
  const select = createTreeMetadataSelector();
  const first = select(state(rows, null));
  expect(select(state(rows, 1))).toBe(first);
  expect(select(state(rows, null, [1, 2, 3]))).toBe(first);
  const moved = rows.map((l) => (l.id === 1 ? { ...l, tools: { ...l.tools, left: 900 } } : l));
  expect(select(state(moved, 1))).toBe(first);
  const renamed = moved.map((l) => (l.id === 2 ? { ...l, title: "Renamed" } : l));
  const next = select(state(renamed, 1));
  expect(next).not.toBe(first);
  expect(next.filter((row, i) => row !== first[i]).map((r) => r.id)).toEqual([2]);
});
it("only old/new selected Boolean changes, additive and cleared groups preserve unaffected rows", () => {
  const active = (s: EditorState) => rows.map((r) => isLayerSelected(s, r.id));
  const changed = (a: EditorState, b: EditorState) =>
    active(b).flatMap((v, i) => (v !== active(a)[i] ? [i + 1] : []));
  expect(changed(state(rows, null), state(rows, 1))).toEqual([1]);
  expect(changed(state(rows, 1), state(rows, 2))).toEqual([1, 2]);
  expect(changed(state(rows, 2), state(rows, null, [2, 3]))).toEqual([3]);
  expect(changed(state(rows, null, [2, 3]), state(rows, null, [2]))).toEqual([3]);
  expect(changed(state(rows, null, [2]), state(rows, null))).toEqual([2]);
});
