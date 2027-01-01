import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEditorContext } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { TextLayer as PreviewLayer } from "@pod/components/ArtworkMockup/components/TextLayer";
import EditorLayer from "@pod/features/(admin)/artwork-editor/artwork-canvas/layers/text-layer";
import { prepareNativeTextPaint } from "@pod/components/ArtworkCanvas/native-text-paint";
import { fitWrappedText } from "@pod/utils/artwork/text-resize-layout";
import type { IArtworkLayer } from "@pod/types/artwork";

const text = "Lorem Ipsum is simply dummy text of the printing and typesetting industry.";
const layer = {
  id: 866124,
  layer_id: 866124,
  pid: 0,
  type: "paragraph",
  title: "Paragraph",
  visible: true,
  selectable: true,
  tools: {
    left: 100,
    top: 120,
    width: 598,
    height: 225,
    angle: 0,
    originX: "left",
    originY: "top",
    fontSize: 50,
    __fontSize: 50,
    fontSizeMode: "fixed",
    fontFamily: "Arial",
    fontUrl: "",
    text,
    textAlign: "center",
    fill: "#000",
    lineHeight: 1.5,
  },
  property: {
    base_paragraph: { text, verticalAlign: "middle" },
    individuation_paragraph: { option: 0 },
  },
} as unknown as IArtworkLayer;

const host = document.createElement("div");
document.body.append(host);
const root = createRoot(host);
function pixels(ctx: CanvasRenderingContext2D) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity,
    outside = 0;
  const rgba = ctx.getImageData(0, 0, 800, 800).data;
  for (let y = 0; y < 800; y++)
    for (let x = 0; x < 800; x++) {
      if (rgba[(y * 800 + x) * 4 + 3] < 12) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (
        x < layer.tools.left ||
        x >= layer.tools.left + layer.tools.width ||
        y < layer.tools.top ||
        y >= layer.tools.top + layer.tools.height
      )
        outside++;
    }
  return {
    left,
    right,
    top,
    bottom,
    outside,
    topGap: top - layer.tools.top,
    bottomGap: layer.tools.top + layer.tools.height - 1 - bottom,
  };
}
async function render(kind: "editor" | "preview", align: "top" | "center") {
  layer.property.base_paragraph!.verticalAlign = align === "center" ? "middle" : "top";
  flushSync(() =>
    root.render(
      <NextIntlClientProvider locale="zh-CN" messages={{}} timeZone="UTC">
        <ArtworkEditorContext artwork={null}>
          <ArtworkMockupProvider layers={[layer]} builtin={false}>
            <svg width={800} height={800} viewBox="0 0 800 800">
              <g data-layer="866124-Paragraph">
                {kind === "editor" ? (
                  <EditorLayer
                    layer={layer}
                    zoom={1}
                    cachedRect={null}
                    isActive={true}
                    onClick={() => {}}
                  />
                ) : (
                  <PreviewLayer layer={layer} />
                )}
              </g>
            </svg>
          </ArtworkMockupProvider>
        </ArtworkEditorContext>
      </NextIntlClientProvider>,
    ),
  );
  const svg = host.querySelector("svg")!;
  const content = svg.querySelector("text")!;
  const fittedSize = fitWrappedText(layer, layer.tools, 50);
  const lines = Array.from(content.querySelectorAll("tspan"), (t) => t.textContent);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 800;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let nativeCalls = 0;
  const drawText = ctx.fillText.bind(ctx);
  ctx.fillText = (text, x, y) => {
    nativeCalls++;
    drawText(text, x, y);
  };
  let svgCalls = 0;
  const create = document.createElementNS;
  document.createElementNS = function (...args: Parameters<typeof create>) {
    svgCalls++;
    throw new Error(`Native text requested SVG: ${args[1]}`);
  } as typeof create;
  try {
    const paint = await prepareNativeTextPaint(layer, {
      editor: kind === "editor",
      isActive: true,
    });
    ctx.save();
    paint.draw(ctx);
    ctx.restore();
    paint.dispose?.();
  } finally {
    document.createElementNS = create;
  }
  const native = pixels(ctx);
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("[data-hit-area]").forEach((n) => n.remove());
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }),
  );
  const img = new Image();
  img.src = url;
  await img.decode();
  ctx.clearRect(0, 0, 800, 800);
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  return { kind, align, lines, svgCalls, nativeCalls, fittedSize, native, svg: pixels(ctx) };
}
export async function runProductionParagraph() {
  return [
    await render("editor", "center"),
    await render("preview", "center"),
    await render("editor", "top"),
    await render("preview", "top"),
  ];
}
declare global {
  interface Window {
    runProductionParagraph: typeof runProductionParagraph;
  }
}
window.runProductionParagraph = runProductionParagraph;
