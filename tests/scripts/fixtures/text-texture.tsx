import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEditorContext } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockupProvider } from "@pod/contexts/artwork/ArtworkMockupContext";
import { TextLayer as PreviewLayer } from "@pod/components/ArtworkMockup/components/TextLayer";
import EditorLayer from "@pod/features/(admin)/artwork-editor/artwork-canvas/layers/text-layer";
import {
  describeTextTexture,
  prepareTextTexture,
} from "@pod/components/ArtworkCanvas/text-texture";
import type { IArtworkLayer } from "@pod/types/artwork";

type Options = {
  kind: "editor" | "preview";
  paragraph?: boolean;
  align?: "left" | "center" | "right";
  angle?: number;
  skew?: boolean;
  rtl?: boolean;
  zoom?: number;
};
const side = 800;
const rootHost = document.createElement("div");
document.body.append(rootHost);
const root = createRoot(rootHost);
const texture = document.createElement("canvas");
texture.width = 200;
texture.height = 240;
const textureCtx = texture.getContext("2d")!;
// Tall, partly transparent source to exercise aspect-cover and alpha clipping.
textureCtx.fillStyle = "#da5138";
textureCtx.fillRect(0, 0, 100, 240);
textureCtx.fillStyle = "#0873ce";
textureCtx.fillRect(100, 0, 100, 240);
textureCtx.clearRect(72, 96, 30, 50);
const url = texture.toDataURL("image/png");
function layerFor(options: Options) {
  const text = options.rtl
    ? "مرحبا بالعالم الجميل\nاختبار النص"
    : options.paragraph
      ? "Lorem ipsum dolor sit amet consectetur adipisicing elit"
      : "Texture";
  const layer = {
    id: 42,
    layer_id: 42,
    pid: 0,
    title: "Texture",
    type: options.paragraph ? "paragraph" : "text",
    visible: true,
    selectable: true,
    tools: {
      left: options.paragraph ? 80 : 220,
      top: 135,
      width: 340,
      height: options.paragraph ? 190 : 92,
      angle: options.angle ?? 0,
      fontSize: options.paragraph ? 34 : 54,
      fontFamily: "Arial",
      text,
      textAlign: options.align ?? "center",
      textInkOffsetX: options.paragraph ? 0 : 4,
      fill: "transparent",
      lineHeight: 1.3,
      letterSpacing: 24,
      skewEnable: !!options.skew,
      skewX: options.skew ? 13 : 0,
      skewY: options.skew ? -8 : 0,
    },
    property: {
      base_paragraph: {
        text,
        backgroundEnabled: true,
        backgroundUrl: url,
        verticalAlign: "middle",
      },
      base_text: { text, backgroundEnabled: true, backgroundUrl: url },
      individuation_paragraph: { option: 0, rightToLeft: !!options.rtl },
      individuation_text: { option: 0 },
    },
  } as unknown as IArtworkLayer;
  return layer;
}
function canvasContext() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}
function data(ctx: CanvasRenderingContext2D) {
  return ctx.getImageData(0, 0, side, side).data;
}
function compare(reference: Uint8ClampedArray, native: Uint8ClampedArray) {
  let expected = 0,
    actual = 0,
    overlap = 0,
    union = 0,
    error = 0,
    red = 0,
    blue = 0;
  for (let i = 0; i < native.length; i += 4) {
    const a = reference[i + 3],
      b = native[i + 3];
    expected += a > 24 ? 1 : 0;
    actual += b > 24 ? 1 : 0;
    overlap += a > 24 && b > 24 ? 1 : 0;
    union += a > 24 || b > 24 ? 1 : 0;
    if (a > 24 && b > 24) {
      error +=
        Math.abs(reference[i] - native[i]) +
        Math.abs(reference[i + 1] - native[i + 1]) +
        Math.abs(reference[i + 2] - native[i + 2]);
    }
    if (b > 128 && native[i] > 160 && native[i + 2] < 100) red++;
    if (b > 128 && native[i] < 100 && native[i + 2] > 160) blue++;
  }
  return {
    expected,
    actual,
    overlap: overlap / union,
    channelError: error / Math.max(1, overlap * 3),
    red,
    blue,
  };
}
async function run(options: Options) {
  const layer = layerFor(options);
  const zoom = options.zoom ?? 1;
  flushSync(() =>
    root.render(
      <NextIntlClientProvider locale="zh-CN" messages={{}} timeZone="UTC">
        <ArtworkEditorContext artwork={null}>
          <ArtworkMockupProvider layers={[layer]} builtin={false}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width={side}
              height={side}
              viewBox={`0 0 ${side} ${side}`}
            >
              <g data-layer="42">
                {options.kind === "editor" ? (
                  <EditorLayer
                    layer={layer}
                    zoom={zoom}
                    cachedRect={null}
                    isActive={false}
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
  const svg = rootHost.querySelector("svg")!.cloneNode(true) as SVGSVGElement;
  // Compare native texture with the actual common production texture component.
  // Base text has transparent fill and no stroke; editor-only guides discarded.
  const clip = svg.querySelector("clipPath")!;
  const textureGroup = clip.closest("g")!;
  while (svg.firstChild) svg.firstChild.remove();
  svg.append(textureGroup);
  const reference = canvasContext();
  const svgUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }),
  );
  const refImage = new Image();
  refImage.src = svgUrl;
  await refImage.decode();
  reference.drawImage(refImage, 0, 0);
  URL.revokeObjectURL(svgUrl);

  const { tools } = layer;
  const desc = describeTextTexture(layer, {
    width: tools.width * zoom,
    height: tools.height * zoom,
    left: tools.left * zoom,
    top: tools.top * zoom,
    angle: tools.angle,
    fontSize: tools.fontSize! * zoom,
    fontFamily: `'${tools.fontFamily}'`,
    zoom,
  })!;
  const native = canvasContext();
  let glyphs = 0,
    svgBlobs = 0;
  const originalFill = CanvasRenderingContext2D.prototype.fillText;
  const originalUrl = URL.createObjectURL;
  CanvasRenderingContext2D.prototype.fillText = function (
    text: string,
    x: number,
    y: number,
    maxWidth?: number,
  ) {
    glyphs++;
    originalFill.call(this, text, x, y, maxWidth);
  };
  URL.createObjectURL = (object) => {
    if (object instanceof Blob && object.type.includes("svg")) svgBlobs++;
    return originalUrl.call(URL, object);
  };
  try {
    const paint = await prepareTextTexture(desc);
    paint(native);
    const firstGlyphs = glyphs;
    const first = data(native);
    native.clearRect(0, 0, side, side);
    paint(native);
    const second = data(native);
    return {
      options,
      ...compare(data(reference), first),
      glyphs,
      firstGlyphs,
      svgBlobs,
      cacheIdentical: first.every((v, i) => v === second[i]),
    };
  } finally {
    CanvasRenderingContext2D.prototype.fillText = originalFill;
    URL.createObjectURL = originalUrl;
  }
}
export async function runTextTexture() {
  const cases: Options[] = [
    { kind: "preview" },
    { kind: "editor", zoom: 1.4, align: "left", angle: 9 },
    { kind: "preview", align: "right", angle: -17, skew: true },
    { kind: "preview", paragraph: true },
    { kind: "editor", paragraph: true, zoom: 1.4, angle: 13 },
    { kind: "preview", paragraph: true, rtl: true, align: "right" },
  ];
  const results = [];
  for (const options of cases) results.push({ options, result: await run(options) });
  return results;
}
declare global {
  interface Window {
    runTextTexture: typeof runTextTexture;
  }
}
window.runTextTexture = runTextTexture;
