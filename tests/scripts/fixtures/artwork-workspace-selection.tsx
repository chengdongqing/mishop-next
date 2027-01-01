import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { App } from "antd";
import ArtworkCanvas from "@pod/features/(admin)/artwork-editor/artwork-canvas";
import {
  EngineControl,
  EditorEngineProvider,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import {
  ArtworkEditorContext,
  useEditor,
  useEditorActions,
  useEditorApi,
  selectLayers,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { useNavigate, useLocation } from "@pod/routing/navigation";

const layer = (id: number, left: number, top: number, fill: string): IArtworkLayer => ({
  id,
  layer_id: id,
  pid: 0,
  title: "Layer " + id,
  type: LayerType.COLOR,
  index_layer: id,
  index_preview: id,
  visible: true,
  selectable: true,
  property: {},
  tools: { left, top, width: 120, height: 90, angle: 0, originX: "left", originY: "top", fill },
});
const artwork: IArtwork = {
  id: 42,
  width: 600,
  high: 400,
  templates: [
    {
      id: 1,
      tid: 1,
      sort: 1,
      name: "Default",
      layers: [layer(1, 140, 0, "#d24"), layer(2, 360, 180, "#35a")],
    },
  ],
  name: "Click workspace",
  preview_image: "",
  status: null,
  publish: false,
  type: "image",
  update: false,
  style: "PNG-RGB",
  clipart_categories: [],
  plan_config: { type: 0, title: "", placeholder: "" },
};
function Workspace() {
  const selected = useEditor((s) => s.currentLayerId),
    group = useEditor((s) => s.temporaryLayerGroup);
  const layers = useEditor(selectLayers),
    api = useEditorApi();
  const { setSelection, editLayer, setZoom } = useEditorActions();
  const nav = useNavigate(),
    location = useLocation();
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("fixture-navigation", update);
    return () => window.removeEventListener("fixture-navigation", update);
  }, []);
  function reset() {
    editLayer(1, (draft) => Object.assign(draft.tools, artwork.templates[0].layers[0].tools));
    editLayer(2, (draft) => Object.assign(draft.tools, artwork.templates[0].layers[1].tools));
    setSelection({ currentLayerId: 1, temporaryLayerGroup: [] });
    setZoom(0.8);
  }
  useEffect(() => {
    Reflect.set(window, "__selectionState", () => ({
      selected: api.getState().currentLayerId,
      group: api.getState().temporaryLayerGroup,
      rect: api.getState().rect,
      layer: selectLayers(api.getState())[0].tools,
    }));
  }, [api]);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 960, height: 680 }}>
      <header>
        <EngineControl gpuComparison htmlControlComparison />
        <button onClick={reset}>Reset layer</button>
        <button
          onClick={() =>
            editLayer(1, (draft) => {
              draft.tools.top = -75;
            })
          }
        >
          Outside layer
        </button>
        <button onClick={() => setSelection({ currentLayerId: null, temporaryLayerGroup: [1, 2] })}>
          Select group
        </button>
        <button
          onClick={() => {
            setSelection({ currentLayerId: 1, temporaryLayerGroup: [] });
            nav("/artworks/42/1", { replace: true });
          }}
        >
          Edit detail
        </button>
      </header>
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <aside style={{ width: 150, background: "#eee" }}>
          <button
            onClick={() =>
              editLayer(1, (draft) => {
                draft.tools.fill = "#4c8";
              })
            }
          >
            Edit fill
          </button>
          <input aria-label="Layer name" defaultValue="Layer 1" />
        </aside>
        <main style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <button>Toolbar action</button>
          <ArtworkCanvas />
        </main>
        <aside style={{ width: 120, background: "#eee" }}>
          <button>Right panel</button>
        </aside>
      </div>
      <output id="selected">{selected}</output>
      <output id="group">{JSON.stringify(group)}</output>
      <output id="path">{path}</output>
      <output id="geometry">{JSON.stringify(layers[0]?.tools)}</output>
    </div>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <App>
      <ArtworkEditorContext artwork={artwork}>
        <EditorEngineProvider>
          <Workspace />
        </EditorEngineProvider>
      </ArtworkEditorContext>
    </App>
  </NextIntlClientProvider>,
);
