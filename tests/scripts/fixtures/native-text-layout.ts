import { prepareNativeTextPaint } from "@pod/components/ArtworkCanvas/native-text-paint";
import type { IArtworkLayer } from "@pod/types/artwork";

declare global {
  interface Window {
    runNativeTextLayout: () => Promise<{
      calls: string[];
      inside: number;
      outside: number;
      red: number;
      blue: number;
      svgCalls: number;
    }>;
  }
}
window.runNativeTextLayout = async () => {
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 200;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const calls: string[] = [];
  const native = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    calls.push(text);
    return maxWidth === undefined
      ? native.call(this, text, x, y)
      : native.call(this, text, x, y, maxWidth);
  };
  const paragraph = {
    id: 1,
    layer_id: 1,
    type: "paragraph",
    title: "Text",
    visible: true,
    tools: {
      left: 30,
      top: 20,
      width: 100,
      height: 56,
      angle: 0,
      fontSize: 24,
      fontFamily: "Arial",
      text: "First line\nA really long paragraph contains many words\n最后一行",
      fill: "black",
      textAlign: "left",
      letterSpacing: 1000 / 24,
      lineHeight: 1,
    },
    property: { base_paragraph: { verticalAlign: "top" }, individuation_paragraph: { option: 0 } },
  } as IArtworkLayer;
  const colored = {
    id: 2,
    layer_id: 2,
    type: "text",
    title: "Colored",
    visible: true,
    tools: {
      left: 25,
      top: 135,
      width: 100,
      height: 40,
      angle: 0,
      fontSize: 22,
      fontFamily: "Arial",
      text: "AB",
      fill: "red,blue",
      textAlign: "left",
    },
    property: {},
  } as IArtworkLayer;
  let svgCalls = 0;
  const create = document.createElementNS;
  document.createElementNS = function (...args: Parameters<typeof create>) {
    svgCalls++;
    throw new Error(`Unexpected SVG element: ${args[1]}`);
  } as typeof create;
  try {
    for (const layer of [paragraph, colored]) {
      const result = await prepareNativeTextPaint(layer);
      ctx.save();
      result.draw(ctx);
      ctx.restore();
      result.dispose?.();
    }
  } finally {
    document.createElementNS = create;
    CanvasRenderingContext2D.prototype.fillText = native;
  }
  let inside = 0,
    outside = 0,
    red = 0,
    blue = 0;
  const pixels = ctx.getImageData(0, 0, 240, 200).data;
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 240; x++) {
      const i = (y * 240 + x) * 4;
      if (!pixels[i + 3]) continue;
      if (y < 100) {
        if (x >= 30 && x < 130 && y >= 20 && y < 76) inside++;
        else outside++;
      } else if (pixels[i] > 150 && pixels[i + 2] < 100) red++;
      else if (pixels[i + 2] > 150 && pixels[i] < 100) blue++;
    }
  return { calls, inside, outside, red, blue, svgCalls };
};
