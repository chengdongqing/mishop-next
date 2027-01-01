import { ZoomControl } from "@pod/components/Controls/ZoomControl/ZoomControl";
import { CanvasRenderer } from "render-lattice/canvas";
import { newMaterial } from "@pod/utils/artwork/material";
import { ImageLayerOption } from "@pod/enums/layer";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { App } from "antd";
import ArtworkCanvas from "@pod/features/(admin)/artwork-editor/artwork-canvas";
import { EngineControl, EditorEngineProvider } from "./editor-comparison-controls";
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
const image = document.createElement("canvas");
image.width = image.height = 256;
const ic = image.getContext("2d")!;
const g = ic.createLinearGradient(0, 0, 256, 256);
g.addColorStop(0, "#184c83");
g.addColorStop(1, "#f4b85e");
ic.fillStyle = g;
ic.fillRect(0, 0, 256, 256);
const url = image.toDataURL();
ic.clearRect(0, 0, 256, 256);
ic.fillStyle = "#fff";
ic.beginPath();
ic.ellipse(128, 128, 120, 110, 0, 0, Math.PI * 2);
ic.fill();
const mask = image.toDataURL();
const text = (id: number, x: number, y: number): IArtworkLayer => ({
  ...layer(id, x, y, "#a57d38"),
  title: "Material " + id,
  type: LayerType.TEXT,
  property: { base_text: { text: "GOLD " + id, option: 1 } },
  tools: {
    left: x,
    top: y,
    width: 170,
    height: 54,
    angle: 0,
    originX: "center",
    originY: "center",
    text: "GOLD " + id,
    fontSize: 43,
    fontFamily: "Arial",
    textAlign: "center",
    fill: "#b18440",
    material: { ...newMaterial("gold"), intensity: 90, depth: 65, texture: 25, color: "#b18440" },
  },
});
const photo = (id: number, x: number, y: number): IArtworkLayer => ({
  ...layer(id, x, y, ""),
  type: LayerType.IMAGE,
  title: "Photo " + id,
  url,
  property: {
    individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
    imageUpload: { type: 3, customShape: { enabled: true, type: 2, uploadShapeUrl: mask } },
  },
  tools: {
    left: x,
    top: y,
    width: 140,
    height: 130,
    angle: 0,
    originX: "left",
    originY: "top",
    shadowEnabled: true,
    shadowBlur: 8,
    shadowColor: "#000",
    shadowDistance: 12,
  },
});
const artwork: IArtwork = {
  id: 42,
  width: 1000,
  high: 640,
  templates: [
    {
      id: 1,
      tid: 1,
      sort: 1,
      name: "Default",
      layers: [
        text(1, 500, 320),
        photo(2, 410, 130),
        ...[
          text(3, 120, 90),
          text(4, 850, 100),
          text(5, 160, 500),
          text(6, 820, 510),
          photo(7, 40, 180),
          photo(8, 820, 250),
          photo(9, 200, 115),
          photo(10, 640, 360),
        ],
      ],
    },
  ],
  name: "Drag performance",
  preview_image: "",
  status: null,
  publish: false,
  type: "image",
  update: false,
  style: "PNG-RGB",
  clipart_categories: [],
  plan_config: { type: 0, title: "", placeholder: "" },
};
if (new URLSearchParams(location.search).has("zoom"))
  artwork.templates[0].layers.push({
    ...layer(-1, 0, 0, "#e0e6ef"),
    selectable: false,
    tools: {
      left: 0,
      top: 0,
      width: 1000,
      height: 640,
      angle: 0,
      originX: "left",
      originY: "top",
      fill: "#e0e6ef",
    },
  });
const stats = {
  prepared: 0,
  prepareMs: 0,
  activePrepared: 0,
  paint: 0,
  paintMs: 0,
  gpu: 0,
  cpuPixels: 0,
  scratchResize: 0,
  mainClears: 0,
  measure: 0,
};
const resetStats = () =>
  Object.keys(stats).forEach((k) => {
    stats[k as keyof typeof stats] = 0;
  });
const prepare = CanvasRenderer.prototype.prepareLayer;
CanvasRenderer.prototype.prepareLayer = async function (...args: Parameters<typeof prepare>) {
  const start = performance.now();
  stats.prepared++;
  if (args[0].id === "1" || args[0].id === "2") stats.activePrepared++;
  try {
    const result = await prepare.apply(this, args);
    const draw = result.draw;
    return {
      ...result,
      draw(...params: Parameters<typeof draw>) {
        const at = performance.now();
        stats.paint++;
        try {
          draw(...params);
        } finally {
          stats.paintMs += performance.now() - at;
        }
      },
    };
  } finally {
    stats.prepareMs += performance.now() - start;
  }
};
const gpu = WebGLRenderingContext.prototype.drawArrays;
WebGLRenderingContext.prototype.drawArrays = function (...args) {
  stats.gpu++;
  return gpu.apply(this, args);
};
const read = CanvasRenderingContext2D.prototype.getImageData;
CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...rest) {
  stats.cpuPixels += w * h;
  return read.call(this, x, y, w, h, ...rest);
};
const clear = CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect = function (...args) {
  if (this.canvas.hasAttribute("data-artwork-canvas")) stats.mainClears++;
  return clear.apply(this, args);
};
const measure = CanvasRenderingContext2D.prototype.measureText;
CanvasRenderingContext2D.prototype.measureText = function (...args) {
  stats.measure++;
  return measure.apply(this, args);
};
for (const property of ["width", "height"] as const) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, property)!;
  Object.defineProperty(HTMLCanvasElement.prototype, property, {
    ...descriptor,
    set(this: HTMLCanvasElement, v: number) {
      if (!this.isConnected) stats.scratchResize++;
      descriptor.set!.call(this, v);
    },
  });
}
Object.assign(window, { dragPerformanceStats: stats, resetDragPerformanceStats: resetStats });
function Workspace() {
  const selected = useEditor((s) => s.currentLayerId),
    group = useEditor((s) => s.temporaryLayerGroup);
  const layers = useEditor(selectLayers),
    api = useEditorApi();
  const { setSelection, editLayer, setZoom, undo, redo, updateSettings } = useEditorActions();
  const zoom = useEditor((s) => s.zoom),
    container = useEditor((s) => s.containerSize);
  const nav = useNavigate(),
    location = useLocation();
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("fixture-navigation", update);
    return () => window.removeEventListener("fixture-navigation", update);
  }, []);
  function reset(id: number, zoom: number) {
    editLayer(1, (draft) => Object.assign(draft.tools, artwork.templates[0].layers[0].tools));
    editLayer(2, (draft) => Object.assign(draft.tools, artwork.templates[0].layers[1].tools));
    setSelection({ currentLayerId: id, temporaryLayerGroup: [] });
    setZoom(zoom);
    updateSettings({ smartGuides: false, showGrid: false });
  }
  useEffect(() => {
    Reflect.set(window, "__selectionState", () => ({
      selected: api.getState().currentLayerId,
      group: api.getState().temporaryLayerGroup,
      rect: api.getState().rect,
      layer: selectLayers(api.getState()).find((l) => l.id === api.getState().currentLayerId)
        ?.tools,
      layers: selectLayers(api.getState())
        .slice(0, 2)
        .map((l) => l.tools),
    }));
  }, [api]);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 1280, height: 800 }}>
      <header>
        <EngineControl gpuComparison htmlControlComparison />
        <ZoomControl
          zoom={zoom}
          artworkSize={{ width: artwork.width, height: artwork.high }}
          containerSize={container}
          onChange={setZoom}
        />
        {[1, 3, 5].flatMap((z) =>
          [1, 2].map((id) => (
            <button key={z + "-" + id} onClick={() => reset(id, z)}>
              Start {id} {z}x
            </button>
          )),
        )}
        <button onClick={undo}>Undo</button>
        <button onClick={redo}>Redo</button>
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
