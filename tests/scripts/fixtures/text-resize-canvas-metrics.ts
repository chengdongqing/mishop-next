import { createTextResizeSession, fitWrappedText } from "@pod/utils/artwork/text-resize-layout";
import { measureTextInk, layoutCurveGlyphs, graphemes } from "@pod/utils/artwork/text-ink-metrics";
import { curveCircle } from "@pod/utils/geometry";
import type { IArtworkLayer } from "@pod/types/artwork";

function layer(text: string, changes: Partial<IArtworkLayer["tools"]> = {}): IArtworkLayer {
  return {
    id: 1,
    layer_id: 1,
    type: "text",
    title: "text",
    visible: true,
    selectable: true,
    tools: {
      left: 200,
      top: 200,
      width: 400,
      height: 180,
      angle: 0,
      fontSize: 70,
      fontFamily: "Georgia",
      text,
      textAlign: "center",
      originX: "center",
      originY: "center",
      ...changes,
    },
    property: {},
  } as IArtworkLayer;
}
export function runTextResizeCanvasMetrics() {
  let svgCalls = 0;
  const original = document.createElementNS;
  document.createElementNS = function (...args: Parameters<typeof original>) {
    svgCalls++;
    throw Error(`SVG created during Canvas sizing: ${args[1]}`);
  } as typeof original;
  try {
    const cases = [
      layer("Glyph fjQy"),
      layer("AV café 👩‍💻", { curveEnable: true, curveRadius: 60, letterSpacing: 25 }),
      layer("नमस्ते दुनिया العربية", { curveEnable: true, curveRadius: -50 }),
      layer("Italic jQ", { textAlign: "left", skewEnable: true, skewX: 15, skewY: -8 }),
    ];
    const rows = cases.map((base) => {
      const { tools } = base;
      const patch = createTextResizeSession(base).layout({
        left: 200,
        top: 200,
        width: 240,
        height: 100,
        angle: 0,
      });
      const resized = measureTextInk({
        text: tools.text!,
        fontFamily: tools.fontFamily!,
        fontSize: patch.fontSize,
        spacing: ((tools.letterSpacing || 0) * patch.fontSize) / 1000,
        align: tools.textAlign!,
        curveRadius: tools.curveEnable ? tools.curveRadius : undefined,
        skewX: tools.skewEnable ? tools.skewX : 0,
        skewY: tools.skewEnable ? tools.skewY : 0,
      });
      return {
        text: tools.text,
        font: patch.fontSize,
        bounds: resized,
        height: 2 * Math.max(-resized.minY, resized.maxY),
        width:
          tools.textAlign === "center"
            ? 2 * Math.max(-resized.minX, resized.maxX)
            : resized.maxX - resized.minX,
      };
    });
    const paragraph = {
      ...layer("Lorem Ipsum is simply dummy text of the printing and typesetting industry.", {
        width: 598,
        height: 225,
        fontSize: 50,
        fontFamily: "Arial",
        lineHeight: 1.5,
      }),
      type: "paragraph",
      property: {
        base_paragraph: { verticalAlign: "top" },
        individuation_paragraph: { option: 0 },
      },
    } as IArtworkLayer;
    const paragraphFont = fitWrappedText(paragraph, paragraph.tools, 50);
    const c = document.createElement("canvas").getContext("2d")!;
    c.font = "70px Georgia";
    const text = "العربية नमस्ते";
    const circle = curveCircle(50, 70, true);
    const shaped = layoutCurveGlyphs(
      c,
      text,
      70,
      0,
      circle,
      "middle",
      graphemes(text).map((glyph) => ({ glyph })),
      "rtl",
    );
    return {
      svgCalls,
      rows,
      paragraphFont,
      shaped: shaped.shaped,
      shapedWidth: shaped.whole.advance,
      shapedGlyphs: shaped.glyphs.length,
    };
  } finally {
    document.createElementNS = original;
  }
}
declare global {
  interface Window {
    runTextResizeCanvasMetrics: typeof runTextResizeCanvasMetrics;
  }
}
window.runTextResizeCanvasMetrics = runTextResizeCanvasMetrics;
