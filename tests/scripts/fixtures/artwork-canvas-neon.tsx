import { createRoot } from "react-dom/client";
import { useContext, useMemo, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEditorContext } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { NativeCanvasSurface, SceneOrder } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { NativeArtworkLayer } from "@pod/components/ArtworkCanvas/NativeArtworkLayer";
import { prepareNativeNeonPaint } from "@pod/components/ArtworkCanvas/neon-paint";
import { ArtworkEngineContext } from "@/contexts/artwork-engine";
import {
  EditorEngineProvider,
  EngineControl,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import EditorNeon from "@pod/features/(admin)/artwork-editor/artwork-canvas/layers/neon-layer";
import { NeonLayer as MockupNeon } from "@pod/components/ArtworkMockup/components/NeonLayer";
import { LayerType } from "@pod/enums/layer";
import type { IArtworkLayer } from "@pod/types/artwork";

const createLayer = (
  mode: number,
  index: number,
  text: string,
  angle: number,
  stroke: number,
): IArtworkLayer => ({
  id: index + 1,
  layer_id: index + 1,
  title: "Neon",
  type: LayerType.NEON,
  index_layer: index,
  index_preview: index,
  visible: true,
  selectable: true,
  pid: 0,
  property: { neon: { text, colorCategory: mode } },
  tools: {
    left: 24,
    top: index * 126 + 15,
    width: 310,
    height: 104,
    angle,
    text,
    fontFamily: "Arial",
    fontSize: 40,
    lineHeight: 1.15,
    textAlign: "center",
    fill: "#ffffff",
    // Actual last RGB swatch has no color field; selecting it clears stroke.
    stroke: mode === 18 ? undefined : "#ed25f8",
    strokeEnable: true,
    strokeWidth: stroke,
  },
});
function Demo() {
  const [changed, setChanged] = useState(false);
  const [large, setLarge] = useState(false);
  const [lastEffect, setLastEffect] = useState(false);
  const fixed = useMemo(
    () =>
      createLayer(
        lastEffect ? 18 : 2,
        0,
        changed ? "FIXED NEW" : "FIXED",
        changed ? -6 : 0,
        changed ? 4 : 7,
      ),
    [changed, lastEffect],
  );
  const pulse = useMemo(() => createLayer(18, 1, "PULSE", 6, 5), []);
  const flow = useMemo(() => createLayer(19, 2, "FLOW", -4, 3), []);
  const layers = useMemo(() => [fixed, pulse, flow], [fixed, pulse, flow]);
  return (
    <NextIntlClientProvider locale="en" messages={{}}>
      <ArtworkEditorContext artwork={null}>
        <EditorEngineProvider>
          <EngineControl />
          <button onClick={() => setChanged(!changed)}>Change fixed</button>
          <button onClick={() => setLarge(!large)}>Resize</button>
          <button onClick={() => setLastEffect(!lastEffect)}>Select last RGB effect</button>
          <ArtworkMockupProvider layers={layers} builtin={false}>
            <NeonSurfaces layers={layers} large={large} />
          </ArtworkMockupProvider>
        </EditorEngineProvider>
      </ArtworkEditorContext>
    </NextIntlClientProvider>
  );
}
function NeonSurfaces({ layers, large }: { layers: IArtworkLayer[]; large: boolean }) {
  const engine = useContext(ArtworkEngineContext);
  return (
    <div style={{ display: "flex", gap: 20 }}>
      {["editor", "preview"].map((id) => (
        <div key={id} id={id} style={{ width: large ? 450 : 360 }}>
          {engine === "canvas" ? (
            <NativeCanvasSurface width={360} height={400}>
              <SceneOrder ids={layers.map((layer) => layer.id)} />
              {layers.map((layer) => (
                <NativeArtworkLayer key={layer.id} layer={layer} editor={id === "editor"} />
              ))}
            </NativeCanvasSurface>
          ) : (
            <svg width="100%" viewBox="0 0 360 400">
              {layers.map((layer) => (
                <g key={layer.id} data-layer={layer.id}>
                  {id === "editor" ? (
                    <EditorNeon
                      layer={layer}
                      isActive={false}
                      zoom={1}
                      cachedRect={null}
                      onClick={() => {}}
                    />
                  ) : (
                    <MockupNeon layer={layer} />
                  )}
                </g>
              ))}
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
// Sample the same real product preview layer at exact relative times, so
// the regression checks pulse brightness rather than just changing RGB.
Object.assign(window, {
  sampleNeonPhase: async () => {
    const layer = createLayer(18, 1, "PULSE", 6, 5);
    const paint = await prepareNativeNeonPaint(layer);
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 800;
    const ctx = canvas.getContext("2d")!;
    const frames = [];
    try {
      for (const time of [0, 1000, 2000]) {
        ctx.resetTransform();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.scale(2, 2);
        paint.draw(ctx, time);
        frames.push(ctx.getImageData(0, 252, 720, 252).data);
      }
    } finally {
      paint.dispose?.();
    }
    let on = 0,
      off = 0,
      returning = 0,
      glowOnly = 0;
    for (let i = 3; i < frames[0].length; i += 4) {
      on += frames[0][i];
      off += frames[1][i];
      returning += frames[2][i];
      if (!frames[1][i]) glowOnly += frames[0][i];
    }
    return { on, off, returning, glowOnly };
  },
});
createRoot(document.getElementById("app")!).render(<Demo />);
