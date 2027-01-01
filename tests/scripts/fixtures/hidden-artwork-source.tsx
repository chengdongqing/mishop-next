import { createRoot } from "react-dom/client";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getRenderer } from "@pod/rendering/engines";
import {
  SceneOrder,
  useNativeScene,
  useSceneLayer,
} from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import styles from "@pod/features/(front)/styles.module.css";
function Content({ color }: { color: string }) {
  const scene = useNativeScene();
  useSceneLayer(
    scene
      ? {
          id: 1,
          prepare: () => ({
            animated: false,
            draw(ctx: CanvasRenderingContext2D) {
              ctx.fillStyle = color;
              ctx.fillRect(0, 0, 500, 1600);
            },
          }),
        }
      : null,
  );
  return scene ? <SceneOrder ids={[1]} /> : <rect width="500" height="1600" fill={color} />;
}
function Demo() {
  const [engine, setEngine] = useState<"svg" | "canvas">("svg"),
    [color, setColor] = useState("#00aa33");
  const { Surface, Reference } = getRenderer(engine);
  return (
    <>
      <header>
        Header{" "}
        <button onClick={() => setColor(color === "#00aa33" ? "#2266dd" : "#00aa33")}>
          Change color
        </button>
        <button onClick={() => setEngine(engine === "svg" ? "canvas" : "svg")}>
          Switch engine
        </button>
      </header>
      <main style={{ overflowX: "clip", overflowY: "visible", padding: 32 }}>
        <div style={{ height: 1000 }} />
        <div style={{ position: "relative" }} data-source-positioning-context>
          <div className={styles.HiddenArtworkSource} data-hidden-source aria-hidden="true">
            <Surface id="artwork_42" sourceId="artwork_42" width={500} height={1600}>
              <Content color={color} />
            </Surface>
          </div>
          <div data-last-content style={{ height: 96, width: 30, position: "relative" }}>
            <Reference id="artwork_42">
              <svg width="30" height="96" viewBox="0 0 500 1600">
                <use href="#artwork_42" width="500" height="1600" />
              </svg>
            </Reference>
          </div>
        </div>
      </main>
      <footer style={{ height: 65 }}>Copyright</footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <Demo />
  </NextIntlClientProvider>,
);
