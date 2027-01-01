// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import {
  ArtworkEditorContext,
  selectCurrentLayer,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useReposition } from "./useReposition";
import { adjustClipartReposition } from "@pod/utils/artwork/clipart-placement";
import { calculateRect } from "@pod/utils/artwork/imageLayerUtils";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { IResourceCategory } from "@pod/types/resource";
import { LayerType, ImageLayerOption } from "@pod/enums/layer";

vi.mock("antd", () => ({ App: { useApp: () => ({ notification: { warning: vi.fn() } }) } }));

it("reopens the saved group rectangle after rotating the actual editor layer and resolves the same preview", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const category = {
    id: 11,
    list: [
      { id: 21, image_url: "/first.png" },
      { id: 22, image_url: "/selected.png" },
    ],
  } as IResourceCategory;
  const layer: IArtworkLayer = {
    id: 1,
    layer_id: 1,
    type: LayerType.IMAGE,
    title: "group",
    pid: 0,
    visible: true,
    selectable: true,
    index_layer: 1,
    index_preview: 1,
    url: "/base.png",
    property: {
      individuation_image: { option: ImageLayerOption.CLIPART_GROUP },
      clipartGroup: { group: { valueCategoryId: 10, valueDefaultGroup: 11, valueDefault: 22 } },
    },
    tools: {
      left: 100,
      top: 50,
      width: 80,
      height: 60,
      angle: 10,
      grouped_reposition: { 11: { left: 10, top: 5, width: 40, height: 30, angle: 15 } },
    },
  };
  const artwork = {
    id: 42,
    width: 400,
    high: 300,
    templates: [{ id: 1, layers: [layer] }],
  } as IArtwork;
  let api!: ReturnType<typeof useEditorApi>;
  let controller!: ReturnType<typeof useReposition>;
  function Probe() {
    api = useEditorApi();
    controller = useReposition();
    return null;
  }
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ArtworkEditorContext artwork={artwork} layerId="1">
          <Probe />
        </ArtworkEditorContext>,
      ),
    );
    await act(async () => controller.startReposition(category, true));
    expect(api.getState().reposition?.clipartUrl).toBe("/selected.png");
    expect(api.getState().rect).toMatchObject({
      left: 110,
      top: 55,
      width: 40,
      height: 30,
      angle: 25,
    });
    const edited = { left: 108, top: 61, width: 48, height: 36, angle: 35 };
    await act(async () => {
      api.getState().actions.setRect(edited);
      controller.saveReposition();
      controller.finishReposition();
    });
    let current = selectCurrentLayer(api.getState())!;
    expect(current.tools.grouped_reposition![11]).toEqual({
      left: 8,
      top: 11,
      width: 48,
      height: 36,
      angle: 25,
    });
    await act(async () =>
      api.getState().actions.editLayer(1, (draft) => {
        const next = { ...draft.tools, angle: 100 };
        adjustClipartReposition(draft.tools, next);
        draft.tools.angle = next.angle;
      }),
    );
    await act(async () => controller.startReposition(category, true));
    current = selectCurrentLayer(api.getState())!;
    const preview = {
      ...current,
      tools: { ...current.tools, __reposition: current.tools.grouped_reposition![11] },
    };
    const rendered = calculateRect(preview, [preview]);
    const reopened = api.getState().rect!;
    for (const key of ["left", "top", "width", "height", "angle"] as const)
      expect(rendered[key]).toBeCloseTo(reopened[key]);
    expect(reopened.angle).toBe(125);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
