import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import NativeMockup from "@pod/features/native-product-preview/NativeMockup";
import {
  ArtworkEngineContext,
  ArtworkMaterial2DContext,
  type ArtworkEngine,
  useArtworkEngine,
} from "@/contexts/artwork-engine";
import { publishFrame } from "@pod/components/ArtworkCanvas/frames";
import { renderNativeMockupImage } from "@/modules/customization/native-mockup-raster";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
const composition: NativeMockupComposition = {
  id: 1,
  name: "Synthetic composed model",
  width: 240,
  height: 180,
  imageUrl: "/base.png",
  skuIds: [],
  layers: [
    {
      id: 1,
      artworkId: 7,
      left: 20,
      top: 15,
      width: 100,
      height: 100,
      originX: "left",
      originY: "top",
      angle: 0,
      opacity: 1,
      mask: { left: 20, top: 40, width: 60, height: 20 },
      perspective: {
        tl: { x: 0, y: 0 },
        tr: { x: 100, y: 4 },
        br: { x: 90, y: 98 },
        bl: { x: 4, y: 100 },
      },
    },
    {
      id: 2,
      type: "image",
      imageUrl: "/overlay.png",
      imageWidth: 80,
      imageHeight: 40,
      left: 140,
      top: 25,
      width: 80,
      height: 40,
      originX: "left",
      originY: "top",
      angle: 0,
      opacity: 0.5,
    },
  ],
};
function makeFrame(changed: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 40;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = changed ? "#0ff" : "#f00";
  ctx.fillRect(0, 0, 40, 40);
  ctx.fillStyle = "#00f";
  ctx.fillRect(40, 0, 40, 40);
  return canvas;
}
function Source({
  engine,
  changed,
  draft = false,
}: {
  engine: ArtworkEngine;
  changed: boolean;
  draft?: boolean;
}) {
  const id = draft ? "artwork_7_live" : "artwork_7";
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (engine !== "canvas" || !ref.current) return;
    const canvas = ref.current;
    canvas.width = 80;
    canvas.height = 40;
    canvas.getContext("2d")!.drawImage(makeFrame(changed), 0, 0);
    canvas.dataset.ready = "true";
    publishFrame(canvas.id);
  }, [engine, changed]);
  return (
    <div style={{ position: "absolute", left: -10000, width: 80, height: 40 }}>
      {engine === "svg" ? (
        <svg id={id} viewBox="0 0 80 40" width="80" height="40">
          <rect width="40" height="40" fill={changed ? "cyan" : "red"} />
          <rect x="40" width="40" height="40" fill="blue" />
        </svg>
      ) : (
        <canvas id={id} ref={ref} />
      )}
    </div>
  );
}
function Demo() {
  const defaultEngine = useArtworkEngine();
  const [override, setEngine] = useState<ArtworkEngine>(),
    [changed, setChanged] = useState(false),
    [draftChanged, setDraftChanged] = useState(false),
    [cpu, setCPU] = useState(false);
  const engine = override ?? defaultEngine;
  Reflect.set(window, "__captureModel", async () =>
    Array.from(
      new Uint8Array(
        await (
          await renderNativeMockupImage(composition, async () => makeFrame(changed), 1)
        ).arrayBuffer(),
      ),
    ),
  );
  return (
    <ArtworkEngineContext.Provider value={engine}>
      <ArtworkMaterial2DContext.Provider value={cpu}>
        <button onClick={() => setEngine("svg")}>SVG preview</button>
        <button onClick={() => setEngine("canvas")}>Canvas preview</button>
        <button onClick={() => setCPU((v) => !v)}>GPU toggle</button>
        <button onClick={() => setChanged((v) => !v)}>Change artwork live</button>
        <Source engine={engine} changed={changed} />
        <Source engine={engine} changed={draftChanged} draft />
        <button onClick={() => setDraftChanged((v) => !v)}>Change draft live</button>
        <section id="draft-model-preview" style={{ width: 240 }}>
          <NativeMockup composition={composition} skuId={1} draftArtworkId={7} />
        </section>
        <section id="model-preview" style={{ width: 240 }}>
          <NativeMockup composition={composition} skuId={1} />
        </section>
      </ArtworkMaterial2DContext.Provider>
    </ArtworkEngineContext.Provider>
  );
}
createRoot(document.getElementById("app")!).render(<Demo />);
