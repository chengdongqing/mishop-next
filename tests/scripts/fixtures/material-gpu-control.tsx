import { createRoot } from "react-dom/client";
import { useMemo, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEngineContext } from "@/contexts/artwork-engine";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import {
  EditorEngineProvider,
  EngineControl,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import { LayerType } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { newMaterial } from "@pod/utils/artwork/material";

const stats = { gpu: 0, cpu: 0, svgBlobs: 0 };
const drawArrays = WebGLRenderingContext.prototype.drawArrays;
WebGLRenderingContext.prototype.drawArrays = function (...args: Parameters<typeof drawArrays>) {
  stats.gpu++;
  return Reflect.apply(drawArrays, this, args);
};
const putImageData = CanvasRenderingContext2D.prototype.putImageData;
CanvasRenderingContext2D.prototype.putImageData = function (
  this: CanvasRenderingContext2D,
  ...args: unknown[]
) {
  stats.cpu++;
  return Reflect.apply(putImageData, this, args);
} as typeof putImageData;
const original = URL.createObjectURL;
URL.createObjectURL = function (object) {
  if (object instanceof Blob && object.type.includes("svg")) stats.svgBlobs++;
  return original.call(URL, object);
};
Object.assign(window, { materialBackendStats: stats });

const artwork = (id: number): IArtwork => ({
  id,
  name: "GPU control regression",
  preview_image: "",
  status: null,
  publish: true,
  type: "",
  update: false,
  width: 360,
  high: 190,
  style: "",
  clipart_categories: [],
  templates: [],
  plan_config: { type: 0, title: "", placeholder: "" },
});
const makeLayer = (text: string): IArtworkLayer => ({
  id: 1,
  layer_id: 1,
  type: LayerType.TEXT,
  title: "Material",
  index_layer: 1,
  index_preview: 1,
  visible: true,
  selectable: true,
  pid: 0,
  property: { base_text: { text, option: 1 } },
  tools: {
    left: 180,
    top: 95,
    width: 250,
    height: 85,
    angle: -7,
    originX: "center",
    originY: "center",
    fontSize: 66,
    fontFamily: "Georgia",
    text,
    textAlign: "center",
    fill: "#764023",
    material: { ...newMaterial("deboss"), intensity: 98, depth: 80, texture: 18, color: "#764023" },
  },
});
function Editor({ id, preview }: { id: number; preview?: boolean }) {
  const [changed, setChanged] = useState(false);
  const art = useMemo(() => artwork(id), [id]);
  const layers = useMemo(() => [makeLayer(changed ? "Grace" : "A. LIN")], [changed]);
  return (
    <EditorEngineProvider>
      <section id={"editor-" + id}>
        <div
          data-test-header
          style={{
            width: 420,
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)",
            alignItems: "center",
          }}
        >
          <span>Design</span>
          <div style={{ justifySelf: "center" }}>
            <EngineControl gpuComparison />
          </div>
          <span style={{ justifySelf: "end" }}>Save</span>
        </div>
        <button onClick={() => setChanged(!changed)}>Change text</button>
        <div style={{ width: 360 }} data-primary>
          <ArtworkMockup artwork={art} layers={layers} formGroups={[]} idSuffix="_editor" />
        </div>
        {preview && (
          <div style={{ width: 360 }} data-preview>
            <ArtworkMockup artwork={art} layers={layers} formGroups={[]} idSuffix="_effect" />
          </div>
        )}
      </section>
    </EditorEngineProvider>
  );
}
createRoot(document.querySelector("#app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <ArtworkEngineContext.Provider value="canvas">
      <div style={{ display: "flex", gap: 24 }}>
        <Editor id={1} preview />
        <Editor id={2} />
      </div>
    </ArtworkEngineContext.Provider>
  </NextIntlClientProvider>,
);
