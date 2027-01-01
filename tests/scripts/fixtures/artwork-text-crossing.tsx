import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { NextIntlClientProvider } from "next-intl";
import { App } from "antd";
import ArtworkCanvas from "@pod/features/(admin)/artwork-editor/artwork-canvas";
import {
  EngineControl,
  EditorEngineProvider,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import {
  ArtworkEditorContext,
  useEditorActions,
  useEditorApi,
  selectLayers,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
const layer: IArtworkLayer = {
  id: 1,
  layer_id: 1,
  pid: 0,
  title: "Cross anchor text",
  type: LayerType.TEXT,
  index_layer: 1,
  index_preview: 1,
  visible: true,
  selectable: true,
  tools: {
    left: 300,
    top: 200,
    width: 120,
    height: 60,
    angle: 23,
    originX: "center",
    originY: "center",
    fontSize: 22,
    fontFamily: "Arial",
    fontType: 1,
    fontUrl: "",
    textAlign: "center",
    text: "LETTERS",
    fill: "#333333",
  },
  property: { base_text: { text: "LETTERS", option: 1 }, individuation_text: { option: 0 } },
};
const artwork: IArtwork = {
  id: 42,
  width: 600,
  high: 400,
  templates: [{ id: 1, tid: 1, sort: 1, name: "Default", layers: [layer] }],
  name: "Cross anchor",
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
  const api = useEditorApi(),
    { setSelection, editLayer, setZoom } = useEditorActions();
  function reset() {
    editLayer(1, (draft) => Object.assign(draft.tools, layer.tools));
    setSelection({ currentLayerId: 1, temporaryLayerGroup: [] });
    setZoom(0.8);
  }
  useEffect(() => {
    Reflect.set(window, "__selectionState", () => ({
      selected: api.getState().currentLayerId,
      layer: selectLayers(api.getState())[0].tools,
    }));
  }, [api]);
  return (
    <div style={{ width: 960, height: 680, display: "flex", flexDirection: "column" }}>
      <header>
        <EngineControl />
        <button onClick={reset}>Reset layer</button>
      </header>
      <main style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <ArtworkCanvas />
      </main>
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
