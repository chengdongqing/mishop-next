import { ZoomControl } from "@pod/components/Controls/ZoomControl/ZoomControl";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useCanvasEngine, useArtworkMaterial2D } from "@/contexts/artwork-engine";
import { useRenderer } from "@pod/rendering/engines";
import {
  useSceneLayer,
  SceneOrder,
  useNativeScene,
} from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { ModelCompositionCanvas } from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/model-composition-canvas";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { NextIntlClientProvider } from "next-intl";
import { EditorEngineProvider, EngineControl } from "./editor-comparison-controls";
import {
  MockupEditorContext,
  useMockupEditorContext,
} from "@pod/contexts/campaign/MockupEditorContext";
import LayerControl from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/layer-control";
import { ModelGridGuides } from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/model-smart-guides";
import { NativeModelSource } from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/campaign-source";
import type { ICampaignLayer } from "@pod/types/campaign";
import {
  MockupComputedContext,
  useMockupComputedContext,
} from "@pod/contexts/campaign/MockupComputedContext";
import MockupCanvas from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/mockup-canvas";
import CampaignLayer from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/campaign-layer";

const texture = document.createElement("canvas");
texture.width = 120;
texture.height = 100;
const ctx = texture.getContext("2d")!;
ctx.fillStyle = "red";
ctx.fillRect(0, 0, 60, 100);
ctx.fillStyle = "blue";
ctx.fillRect(60, 0, 60, 100);
const background = document.createElement("canvas");
background.width = 210;
background.height = 180;
const bg = background.getContext("2d")!;
bg.fillStyle = "#fff";
bg.fillRect(0, 0, 210, 180);
bg.fillStyle = "#fed032";
bg.fillRect(0, 0, 20, 20);
const bgUrl = background.toDataURL();
const layers: ICampaignLayer[] = [
  {
    id: 1,
    title: "Model",
    visible: true,
    type: "image",
    url: texture.toDataURL(),
    rect: { left: 30, top: 30, width: 120, height: 100, angle: 0 },
    mask_enabled: true,
    mask_position: { left: 10, top: 10, width: 95, height: 80 },
    perspective_enabled: true,
    perspective_editing: true,
    perspective_transform: {
      tl: { x: 0, y: 0 },
      tr: { x: 120, y: 0 },
      br: { x: 120, y: 100 },
      bl: { x: 0, y: 100 },
    },
  },
  {
    id: 2,
    title: "Draft artwork",
    visible: true,
    type: "print",
    url: "",
    artwork_id: 42,
    rect: { left: 165, top: 120, width: 40, height: 40, angle: 0 },
  },
  {
    id: 3,
    title: "Half opacity",
    visible: true,
    type: "image",
    url: texture.toDataURL(),
    opacity: 0.5,
    rect: { left: 5, top: 125, width: 40, height: 34, angle: 0 },
  },
];
for (let i = 4; i < 8; i++)
  layers.push({
    ...structuredClone(layers[0]),
    id: i,
    title: "Static perspective " + i,
    rect: { ...layers[0].rect, left: 20 + i * 2, top: 16 + i * 3 },
    perspective_editing: false,
  });
const perf = { gpu: 0, mesh: 0, main: 0 };
const glDraw = WebGLRenderingContext.prototype.drawArrays;
WebGLRenderingContext.prototype.drawArrays = function (...args) {
  perf.gpu++;
  return glDraw.apply(this, args);
};
const clear = CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect = function (...args) {
  if (this.canvas.hasAttribute("data-model-composition-canvas")) perf.main++;
  return clear.apply(this, args);
};
const draw = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage = function (
  this: CanvasRenderingContext2D,
  ...args: unknown[]
) {
  if (!this.canvas.isConnected && args.length === 3) perf.mesh++;
  return Reflect.apply(draw, this, args);
} as typeof draw;
Object.assign(window, {
  modelPerf: perf,
  resetModelPerf: () => {
    perf.gpu = perf.mesh = perf.main = 0;
  },
});
const ambient = document.createElement("canvas");
ambient.id = "artwork_42";
ambient.width = ambient.height = 60;
ambient.dataset.ready = "true";
const ambientCtx = ambient.getContext("2d")!;
ambientCtx.fillStyle = "#ff00ff";
ambientCtx.fillRect(0, 0, 60, 60);
document.body.append(ambient);
ambient.style.cssText = "position:absolute;left:-10000px;opacity:0;";
const sourceCommand = {
  id: 99,
  prepare: () => ({
    animated: false,
    draw(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = "#00aa33";
      ctx.fillRect(0, 0, 60, 60);
    },
  }),
};
function SourceContent() {
  const scene = useNativeScene();
  useSceneLayer(scene ? sourceCommand : null);
  return scene ? <SceneOrder ids={[99]} /> : <rect width="60" height="60" fill="#00aa33" />;
}
function LocalSource() {
  const renderer = useRenderer();
  const Surface = renderer.Surface;
  return (
    <div style={{ position: "absolute", left: -10000, opacity: 0, width: 60 }}>
      <Surface id="artwork_42_model" sourceId="artwork_42_model" width={60} height={60}>
        <SourceContent />
      </Surface>
    </div>
  );
}
function Model() {
  const canvas = useCanvasEngine();
  const context = useMockupEditorContext().value;
  const layer = context.layers[0];
  const { cachedRect, cachedMask, cachedPerspective, guides } = useCachedLayerStore();
  function mode(kind: "perspective" | "mask" | "rect") {
    layer.mask_editing = kind === "mask";
    layer.perspective_editing = kind === "perspective";
    layer.perspective_enabled = kind !== "rect";
    context.currentLayerId = layer.id;
  }
  return (
    <>
      <EngineControl gpuComparison />
      <LocalSource />
      <button onClick={() => mode("mask")}>Edit mask</button>
      <button onClick={() => mode("perspective")}>Edit perspective</button>
      <button onClick={() => mode("rect")}>Edit rectangle</button>
      <button
        onClick={() =>
          useCachedLayerStore
            .getState()
            .setGuides([{ axis: "x", position: 98, start: 0, end: 180 }])
        }
      >
        Show guides
      </button>
      <div
        id="model"
        style={{ position: "relative", width: 210, height: 180, background: "#fff", margin: 50 }}
      >
        {canvas ? (
          <ModelCompositionCanvas
            imageUrl={bgUrl}
            imageSize={{ width: 210, height: 180 }}
            backgroundColor="#fff"
            layers={context.layers}
            currentLayerId={context.currentLayerId ?? layer.id}
            previewArtwork={true}
            cachedRect={cachedRect}
            cachedMask={cachedMask}
            cachedPerspective={cachedPerspective}
            showGrid
            smartGuides
            guides={guides}
            onSelect={(id) => {
              context.currentLayerId = id;
            }}
            controls={
              <LayerControl
                layer={
                  context.layers.find((l) => l.id === (context.currentLayerId ?? layer.id)) ?? layer
                }
                zoom={1}
              />
            }
          />
        ) : (
          <>
            <img src={bgUrl} alt="background" style={{ width: "100%", height: "100%" }} />
            <div style={{ position: "absolute", top: 0, left: 0 }}>
              <CampaignLayer
                layer={context.layers[2]}
                cachedRect={null}
                cachedMask={null}
                cachedPerspective={null}
                zIndex={0}
              />
              <CampaignLayer
                layer={context.layers[1]}
                cachedRect={null}
                cachedMask={null}
                cachedPerspective={null}
                zIndex={1}
              />
              <CampaignLayer
                layer={layer}
                cachedRect={cachedRect}
                cachedMask={cachedMask}
                cachedPerspective={cachedPerspective}
                zIndex={2}
              />
            </div>
            <ModelGridGuides />
            <div style={{ position: "absolute", inset: 0, zIndex: 998 }}>
              <LayerControl layer={layer} zoom={1} />
            </div>
          </>
        )}
      </div>
      <output id="mask">{JSON.stringify(layer.mask_position)}</output>
      <output id="perspective">{JSON.stringify(layer.perspective_transform)}</output>
      <output id="rect">{JSON.stringify(layer.rect)}</output>
      <output id="selected">{context.currentLayerId}</output>
    </>
  );
}

function ActualModel() {
  "use no memo";
  const context = useMockupEditorContext().value;
  const { currentLayer } = useMockupComputedContext();
  const select = (id: number) => {
    context.currentLayerId = id;
  };
  function mode(kind: "perspective" | "mask" | "rect") {
    const layer = context.layers[0];
    layer.rect = { ...layers[0].rect };
    if (kind === "mask") Object.assign(layer.rect, { left: -8, top: -8 });
    layer.mask_position = { ...layers[0].mask_position! };
    layer.perspective_transform = structuredClone(layers[0].perspective_transform!);
    layer.mask_editing = kind === "mask";
    layer.perspective_editing = kind === "perspective";
    layer.perspective_enabled = kind !== "rect";
    select(1);
  }
  return (
    <>
      <EngineControl gpuComparison htmlControlComparison />
      <ZoomControl
        zoom={context.zoom}
        artworkSize={{ width: 210, height: 180 }}
        containerSize={{ width: 1000, height: 700 }}
        onChange={(value) => {
          context.zoom = value;
        }}
      />
      <LocalSource />
      <button onClick={() => select(2)}>Select print layer</button>
      <button
        onClick={() => {
          select(1);
          context.layers[0].mask_editing = true;
          context.layers[0].perspective_editing = false;
        }}
      >
        Select mask
      </button>
      <button
        onClick={() => {
          select(1);
          context.layers[0].mask_editing = false;
          context.layers[0].perspective_editing = true;
        }}
      >
        Select perspective
      </button>
      <button
        onClick={() => {
          context.currentLayerId = null;
        }}
      >
        Clear selection
      </button>
      <button onClick={() => mode("rect")}>Reset rectangle</button>
      {[1, 3, 5].map((zoom) => (
        <button
          key={zoom}
          onClick={() => {
            mode("rect");
            context.layers[0].perspective_enabled = true;
            context.zoom = zoom;
            context.showGrid = false;
            context.smartGuides = false;
          }}
        >
          Performance {zoom}x
        </button>
      ))}
      <button onClick={() => mode("perspective")}>Reset perspective</button>
      <button onClick={() => mode("mask")}>Reset mask</button>
      <input aria-label="Model setting" />
      <output id="actual-selected">{currentLayer?.id}</output>
      <output id="actual-state">
        {JSON.stringify({
          rect: context.layers[0].rect,
          mask: context.layers[0].mask_position,
          perspective: context.layers[0].perspective_transform,
          maskEditing: !!context.layers[0].mask_editing,
          perspectiveEditing: !!context.layers[0].perspective_editing,
          maskEnabled: context.layers[0].mask_enabled,
          perspectiveEnabled: context.layers[0].perspective_enabled,
        })}
      </output>
      <div
        id="actual-model"
        style={{ width: 1000, height: 700, display: "flex", position: "relative" }}
      >
        <MockupCanvas />
      </div>
    </>
  );
}

function AmbientGpuPreference() {
  return <output id="ambient-gpu">{String(useArtworkMaterial2D())}</output>;
}
createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <NextIntlClientProvider locale="en" messages={{}}>
      <AmbientGpuPreference />
      <EditorEngineProvider>
        <NativeModelSource
          value={{
            artworks: [],
            image: { image_url: bgUrl },
            imageSize: { width: 210, height: 180 },
          }}
        >
          <MockupEditorContext layers={layers}>
            <MockupComputedContext>
              {location.search ? <ActualModel /> : <Model />}
            </MockupComputedContext>
          </MockupEditorContext>
        </NativeModelSource>
      </EditorEngineProvider>
    </NextIntlClientProvider>
  </StrictMode>,
);
