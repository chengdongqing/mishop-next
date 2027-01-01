import { createRoot } from "react-dom/client";
import { useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  NativeCanvasSurface,
  SceneGuides,
  SceneOrder,
  useSceneLayer,
} from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { CanvasContext, boxFor, useCanvasControl } from "@pod/components/ArtworkCanvas/interaction";
import { EditorGrid } from "@pod/components/EditorWorkspace/EditorGridGuides";
import { ModelCompositionCanvas } from "../../../src/app/admin/customization/customized-products/[id]/pod-model-editor/model-composition-canvas";
import { EditorControlModeContext } from "@/contexts/artwork-engine";
import type { ICampaignLayer } from "@pod/types/campaign";
const width = 1440,
  height = 1000;
const rect = { left: 300, top: 150, width: 80, height: 60, angle: 0 };
const model: ICampaignLayer = {
  id: 1,
  title: "Print",
  visible: true,
  type: "print",
  url: "",
  rect,
};
const artwork = {
  id: 1,
  prepare: () => ({
    animated: false,
    draw(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = "#b51d42";
      ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
    },
  }),
};
function Content({ select }: { select: () => void }) {
  useSceneLayer(artwork);
  const surface = useContext(CanvasContext);
  useLayoutEffect(() => {
    surface?.layers.set(1, {
      box: boxFor(rect),
      cursor: "pointer",
      start: () => {},
      click: select,
    });
    return () => {
      surface?.layers.delete(1);
    };
  }, [surface, select]);
  return (
    <>
      <SceneOrder ids={[1]} />
      <SceneGuides grid guides={[]} />
    </>
  );
}
function FixtureControl({ onRotate }: { onRotate: () => void }) {
  useCanvasControl({
    rect,
    resizeable: true,
    rotatable: true,
    showSize: true,
    showDegrees: true,
    drag: () => {},
    resize: () => {},
    rotate: onRotate,
  });
  return null;
}
function Host({ name, zoom, children }: { name: string; zoom: number; children: ReactNode }) {
  return (
    <div
      id={name}
      data-editor-viewport
      style={
        {
          width: 360,
          height: 240,
          overflow: "auto",
          position: "relative",
          background: "#202329",
          "--editor-grid-color": "#a4adbc",
        } as React.CSSProperties
      }
    >
      <div
        data-editor-canvas-surface
        style={{ width: width * zoom, height: height * zoom, position: "relative" }}
      >
        {children}
      </div>
    </div>
  );
}
function Fixture() {
  const [zoom, setZoom] = useState(5);
  const [selected, setSelected] = useState("");
  const [separate, setSeparate] = useState(false);
  return (
    <EditorControlModeContext.Provider value={separate ? "canvas-overlay" : "canvas-inline"}>
      <button onClick={() => setZoom(1)}>Reset zoom</button>
      <button onClick={() => setZoom(0.2)}>Fit small artwork</button>
      <button onClick={() => setSeparate(true)}>Separate Canvas</button>
      <output id="selected">{selected}</output>
      <div style={{ display: "flex", gap: 10 }}>
        <Host name="svg" zoom={zoom}>
          <svg
            width={width * zoom}
            height={height * zoom}
            viewBox={`0 0 ${width} ${height}`}
            style={{ display: "block" }}
          >
            <rect
              x={rect.left}
              y={rect.top}
              width={rect.width}
              height={rect.height}
              fill="#b51d42"
            />
            <EditorGrid size={{ width, height }} zoom={zoom} />
          </svg>
        </Host>
        <Host name="design" zoom={zoom}>
          <NativeCanvasSurface
            width={width}
            height={height}
            controls={
              separate ? (
                <FixtureControl onRotate={() => setSelected("design-rotation")} />
              ) : (
                <span />
              )
            }
          >
            <Content select={() => setSelected("design")} />
          </NativeCanvasSurface>
        </Host>
        <Host name="model" zoom={zoom}>
          <ModelCompositionCanvas
            imageSize={{ width, height }}
            backgroundColor="#202329"
            layers={[model]}
            currentLayerId={null}
            previewArtwork={false}
            cachedRect={null}
            cachedMask={null}
            cachedPerspective={null}
            zoom={zoom}
            showGrid
            onSelect={() => setSelected("model")}
            controls={
              separate ? (
                <FixtureControl onRotate={() => setSelected("model-rotation")} />
              ) : undefined
            }
          />
        </Host>
      </div>
    </EditorControlModeContext.Provider>
  );
}
createRoot(document.querySelector("#app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <Fixture />
  </NextIntlClientProvider>,
);
