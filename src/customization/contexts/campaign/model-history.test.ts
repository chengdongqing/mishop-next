import { describe, expect, it } from "vite-plus/test";
import { createModelHistory, type ModelHistoryState } from "./model-history";
import type { ICampaignLayer } from "@pod/types/campaign";

const layer = (id: number): ICampaignLayer => ({
  id,
  title: "Layer " + id,
  visible: true,
  type: "print",
  url: "",
  artwork_id: id,
  rect: { left: 10, top: 12, width: 100, height: 80, angle: 0 },
});
function fixture(limit = 100) {
  const state: ModelHistoryState & { zoom: number } = {
    layers: [layer(1)],
    currentLayerId: 1,
    zoom: 1,
  };
  let controls = { canUndo: false, canRedo: false };
  const history = createModelHistory(
    () => state,
    (document, selection) => {
      state.layers = document.layers;
      state.backgroundColor = document.backgroundColor;
      state.currentLayerId = document.layers.some((l) => l.id === selection) ? selection : null;
    },
    (value) => {
      controls = value;
    },
    limit,
  );
  return { state, history, controls: () => controls };
}
describe("model history via the design editor SnapshotHistory", () => {
  it("commits an entire geometry or color/opacity gesture once and retains real snapshots", () => {
    const { state, history, controls } = fixture();
    history.beginGesture();
    for (let i = 0; i < 20; i++) {
      history.beginGesture();
      state.layers[0].rect.left = 20 + i;
      state.layers[0].rect.angle = i;
      state.layers[0].opacity = i / 20;
      state.backgroundColor = "#abcdef";
    }
    expect(controls().canUndo).toBe(false);
    history.endGesture();
    expect(controls().canUndo).toBe(true);
    history.undo();
    expect(state.layers[0].rect).toMatchObject({ left: 10, angle: 0 });
    expect(state.layers[0].opacity).toBe(1);
    expect(state.backgroundColor).toBeUndefined();
    expect(controls().canUndo).toBe(false);
    history.redo();
    expect(state.layers[0].rect).toMatchObject({ left: 39, angle: 19 });
    expect(state.layers[0].opacity).toBe(0.95);
    expect(state.backgroundColor).toBe("#abcdef");
  });

  it("undoes add/delete/reorder/rename/toggle actions and restores valid selection", () => {
    const { state, history, controls } = fixture();
    history.edit(() => {
      state.layers.unshift(layer(2), layer(3));
      state.currentLayerId = 2;
    });
    history.edit(() => {
      state.layers.reverse();
      state.layers[0].title = "Renamed";
      state.layers[0].visible = false;
    });
    history.edit(() => {
      state.layers = state.layers.filter((l) => l.id !== 2);
      state.currentLayerId = null;
    });
    history.undo();
    expect(state.currentLayerId).toBe(2);
    expect(state.layers.map((l) => l.id)).toEqual([1, 3, 2]);
    history.undo();
    expect(state.layers.map((l) => l.id)).toEqual([2, 3, 1]);
    expect(state.layers.find((l) => l.id === 1)?.title).toBe("Layer 1");
    expect(state.layers.find((l) => l.id === 1)?.visible).toBe(true);
    history.undo();
    expect(state.layers.map((l) => l.id)).toEqual([1]);
    expect(state.currentLayerId).toBe(1);
    expect(controls().canUndo).toBe(false);
    history.redo();
    expect(state.layers).toHaveLength(3);
    history.edit(() => {
      state.layers[0].title = "New branch";
    });
    expect(controls().canRedo).toBe(false);
  });

  it("does not record selection/temporary editing modes or same geometry with reordered keys; bounds history", () => {
    const { state, history, controls } = fixture(2);
    history.edit(() => {
      state.layers[0].mask_position = { left: 3, top: 4, width: 80, height: 60 };
    });
    history.edit(() => {
      state.layers[0].title = "B";
    });
    history.undo();
    expect(controls().canRedo).toBe(true);
    history.edit(() => {
      state.layers[0].mask_editing = true;
      state.zoom = 3;
      state.layers[0].mask_position = { width: 80, height: 60, top: 4, left: 3 };
    });
    expect(controls().canRedo).toBe(true);
    history.redo();
    for (let i = 0; i < 4; i++)
      history.edit(() => {
        state.layers[0].title = String(i);
      });
    history.undo();
    history.undo();
    history.undo();
    expect(state.layers[0].title).toBe("1");
    expect(state.zoom).toBe(3);
    expect(state.layers[0].mask_editing).toBeUndefined();
    expect(controls().canUndo).toBe(false);
  });
});
