import type { IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import type { BoundingRect, Size } from "@pod/types/common";
import { autoFitFontSize, measureText } from "@pod/utils/text";
import { getLetterSpacing, getText, getTextAnchor } from "./textLayerUtils";
import { textFitInset } from "./text-sizing";
import { createCurvePath } from "@pod/utils/geometry";

export function isTextSizedLayer(layer: IArtworkLayer) {
  return layer.type === "text" || layer.type === "paragraph" || layer.type === "neon";
}

export type TextResizePatch = {
  layerId: number;
  rect: BoundingRect;
  fontSize: number;
  actualFontSize?: number;
  fixedWidth?: number;
  fontSizeMode?: "auto" | "fixed";
  inkOffsetX?: number;
};

type GlyphMetrics = Size & { minX?: number; maxX?: number };
type Metrics = {
  measure: typeof measureText;
  fit: typeof autoFitFontSize;
  glyphs?: (layer: IArtworkLayer, text: string, fontSize: number) => GlyphMetrics;
};

let glyphMeasureId = 0;
const SVG_NS = "http://www.w3.org/2000/svg";
function measureSvgGlyphs(layer: IArtworkLayer, text: string, fontSize: number): GlyphMetrics {
  const tools = layer.tools;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.style.cssText =
    "position:fixed;left:-10000px;top:-10000px;visibility:hidden;overflow:visible";
  svg.setAttribute("width", "1");
  svg.setAttribute("height", "1");
  const element = document.createElementNS(SVG_NS, "text");
  element.setAttribute("font-family", tools.fontFamily || "Arial");
  element.setAttribute("font-size", String(fontSize));
  element.setAttribute("text-anchor", getTextAnchor(layer));
  element.setAttribute("dominant-baseline", "central");
  element.setAttribute("letter-spacing", String(getLetterSpacing(tools) ?? 0));
  element.style.whiteSpace = "pre";
  if (tools.curveEnable && tools.curveRadius) {
    const path = document.createElementNS(SVG_NS, "path");
    const id = "pod-measure-path-" + ++glyphMeasureId;
    path.setAttribute("id", id);
    path.setAttribute(
      "d",
      createCurvePath(tools.curveRadius, fontSize, tools.textAlign === "center"),
    );
    svg.append(path);
    const textPath = document.createElementNS(SVG_NS, "textPath");
    textPath.setAttribute("href", "#" + id);
    textPath.setAttribute(
      "startOffset",
      getTextAnchor(layer) === "start" ? "0%" : getTextAnchor(layer) === "end" ? "100%" : "50%",
    );
    textPath.textContent = text;
    element.append(textPath);
  } else element.textContent = text;
  svg.append(element);
  document.body.append(svg);
  try {
    const box = element.getBBox();
    const skewX =
      tools.skewEnable && !tools.curveEnable ? Math.tan(((tools.skewX || 0) * Math.PI) / 180) : 0;
    const skewY =
      tools.skewEnable && !tools.curveEnable ? Math.tan(((tools.skewY || 0) * Math.PI) / 180) : 0;
    // Account for the actual SVG glyph box and authored skew; no screen zoom.
    const points = [box.x, box.x + box.width].flatMap((x) =>
      [box.y, box.y + box.height].map((y) => ({
        x: x + y * skewX,
        y: y + (x + y * skewX) * skewY,
      })),
    );
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxY = Math.max(...points.map((p) => p.y));
    return {
      width: tools.textAlign === "center" ? 2 * Math.max(-minX, maxX) : maxX - minX,
      height: 2 * Math.max(-minY, maxY),
      minX,
      maxX,
    };
  } finally {
    svg.remove();
  }
}
const browserMetrics: Metrics = {
  measure: measureText,
  fit: autoFitFontSize,
  glyphs: measureSvgGlyphs,
};

const finiteFontSize = (value: number | undefined, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;

const validSize = (size: Size) =>
  Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0;

/**
 * Immutable baseline for one resize gesture. Every pointer position is measured
 * against the start, not against a potentially stale or rounded previous frame.
 * One-line metrics are measured once; wrapped fitting is memoized only for the
 * last requested dimensions. No font loads or document writes occur here.
 */
export function createTextResizeSession(layer: IArtworkLayer, metrics: Metrics = browserMetrics) {
  if (!isTextSizedLayer(layer)) throw new Error("Not a scalable text layer");
  const tools = layer.tools;
  const text = getText(layer) || " ";
  const font = finiteFontSize(tools.fontSize, 1);
  const actual = finiteFontSize(tools.__fontSize, font);
  const fixed =
    layer.type === "text" && layer.property.base_text?.scaleOn
      ? layer.property.base_text.fixedWidth
      : undefined;
  const stroke = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) : 0;
  // Explicit pixel metrics for the same family, text and spacing rendered in SVG.
  const measure =
    layer.type === "text"
      ? metrics.measure(text, font, tools.fontFamily || "Arial", {
          letterSpacing: getLetterSpacing(tools),
        })
      : undefined;
  // At least the actual SVG glyph footprint including descenders and effects.
  // A nominal line box can otherwise be smaller than unusual fonts' glyphs.
  let glyph: GlyphMetrics | undefined;
  if (layer.type === "text" && metrics.glyphs) {
    try {
      glyph = metrics.glyphs(layer, text, font);
    } catch {
      /* no SVG layout in non-browser tests */
    }
  }
  const intrinsic =
    measure && validSize(measure)
      ? {
          width: Math.max(measure.width, glyph && validSize(glyph) ? glyph.width : 0),
          height: Math.max(measure.height, glyph && validSize(glyph) ? glyph.height : 0),
        }
      : tools;
  let last: TextResizePatch | undefined;

  return {
    layout(rect: BoundingRect): TextResizePatch {
      if (!validSize(rect) || !validSize(tools)) {
        return {
          layerId: layer.id,
          rect: tools,
          fontSize: font,
          actualFontSize: tools.__fontSize,
          fixedWidth: fixed,
        };
      }
      if (last && last.rect.width === rect.width && last.rect.height === rect.height) {
        return { ...last, rect };
      }
      let fontSize: number;
      let actualFontSize: number | undefined;
      let fixedWidth: number | undefined;
      let fontSizeMode: "auto" | "fixed" | undefined;
      let inkOffsetX: number | undefined;
      if (layer.type === "text") {
        // Respect actual glyph metrics, rather than trusting stale bounding boxes.
        // The normal one-line control is proportional, so width/height agree.
        // For a smaller arbitrary box always take the limiting dimension.
        // Give real SVG rasterization/subpixel rounding a tiny safety inset
        // on both edges (0.4%, at least 2 logical pixels overall). The layer
        // still fills its box; don't clip away italic or descending glyphs.
        const widthInset = 2 * textFitInset(rect.width);
        const heightInset = 2 * textFitInset(rect.height);
        const widthRatio = Math.max(0, rect.width - stroke - widthInset) / intrinsic.width;
        const heightRatio = Math.max(0, rect.height - stroke - heightInset) / intrinsic.height;
        const scale = Math.max(0, Math.min(widthRatio, heightRatio));
        fontSize = Math.max(1, Math.min(9999, Math.floor(font * scale * 100) / 100));
        if (font * scale < 1) actualFontSize = 0;
        if (fixed && fixed > 0 && actualFontSize !== 0) {
          fixedWidth = fixed * (fontSize / font);
          actualFontSize = Math.min(fontSize, (actual * fontSize) / font);
        }
        // A left/right SVG anchor is not the edge of its ink: italic glyphs
        // and stroke can extend behind it. Shift ink locally, not layer/control
        // coordinates. The centered anchor already uses symmetric extents.
        const inkScale = (actualFontSize ?? fontSize) / font;
        const margin = (stroke + widthInset) / 2;
        if (tools.textAlign === "left") {
          inkOffsetX = Math.max(0, margin - (glyph?.minX ?? 0) * inkScale);
        } else if (tools.textAlign === "right") {
          inkOffsetX = -Math.max(0, margin + (glyph?.maxX ?? 0) * inkScale);
        } else inkOffsetX = 0;
      } else {
        // A new gesture may follow a very narrow/small box. Do not use its
        // fitted size as the next maximum. Only an explicitly chosen manual
        // font size remains a stable cap across gestures.
        fontSizeMode = tools.fontSizeMode === "fixed" ? "fixed" : "auto";
        const lineHeight = Math.max(0.1, tools.lineHeight || 1.5);
        const boxMaximum = Math.max(1, Math.min(9999, Math.floor(rect.height / lineHeight)));
        const limit = fontSizeMode === "fixed" ? Math.min(font, boxMaximum) : boxMaximum;
        actualFontSize = fitWrappedText(layer, rect, limit, metrics.fit, text);
        fontSize = fontSizeMode === "fixed" ? font : Math.max(1, actualFontSize);
      }
      return (last = {
        layerId: layer.id,
        rect: { ...rect },
        fontSize,
        actualFontSize,
        fixedWidth,
        fontSizeMode,
        inkOffsetX,
      });
    },
  };
}

/** The preview and the single persisted edit use identical derived values. */
export function applyTextResizePatch(layer: IArtworkLayer, patch: TextResizePatch) {
  Object.assign(layer.tools, patch.rect, {
    fontSize: patch.fontSize,
    __fontSize: patch.actualFontSize,
    ...(patch.fontSizeMode && { fontSizeMode: patch.fontSizeMode }),
    ...(patch.inkOffsetX !== undefined && { textInkOffsetX: patch.inkOffsetX }),
  } satisfies Partial<IArtworkLayerTools>);
  if (patch.fixedWidth !== undefined && layer.property.base_text) {
    layer.property.base_text.fixedWidth = patch.fixedWidth;
  }
}

export function previewTextResize(layer: IArtworkLayer, patch: TextResizePatch): IArtworkLayer {
  const next = {
    ...layer,
    tools: { ...layer.tools },
    property: {
      ...layer.property,
      ...(layer.property.base_text && { base_text: { ...layer.property.base_text } }),
    },
  };
  applyTextResizePatch(next, patch);
  return next;
}

/** Shared wrapped fit for geometry resize and editor text/font/spacing edits. */
export function fitWrappedText(
  layer: IArtworkLayer,
  size: Size,
  fontSize: number,
  fit: typeof autoFitFontSize = autoFitFontSize,
  text = getText(layer) || " ",
): number {
  if (!validSize(size)) return 0;
  const tools = layer.tools;
  return fit(text, {
    maxFontSize: fontSize,
    fontFamily: tools.fontFamily,
    lineHeight: tools.lineHeight || 1,
    containerWidth: size.width,
    containerHeight: size.height,
    strokeWidth: tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) : 0,
    strictInk: true,
    letterSpacingEm: layer.type === "paragraph" ? (tools.letterSpacing || 0) / 1000 : 0,
    verticalAlign: layer.property.base_paragraph?.verticalAlign,
    textAlign: tools.textAlign ?? "center",
    textAnchor: getTextAnchor(layer),
    rightToLeft:
      layer.type === "paragraph" && !!layer.property.individuation_paragraph?.rightToLeft,
    skewX: layer.type === "paragraph" && tools.skewEnable ? tools.skewX : 0,
    skewY: layer.type === "paragraph" && tools.skewEnable ? tools.skewY : 0,
    maxLines:
      layer.type === "paragraph"
        ? layer.property.individuation_paragraph?.inputLineLimit || undefined
        : undefined,
  });
}

export function fitWrappedTextInBox(layer: IArtworkLayer): number {
  const tools = layer.tools;
  const max =
    tools.fontSizeMode === "fixed"
      ? finiteFontSize(tools.fontSize, 1)
      : Math.max(
          1,
          Math.min(9999, Math.floor(tools.height / Math.max(0.1, tools.lineHeight || 1.5))),
        );
  const actual = fitWrappedText(layer, tools, max);
  if (tools.fontSizeMode === "auto") tools.fontSize = Math.max(1, actual);
  return actual;
}

/** Inverse compensation for local skew so translation stays on the box's X axis. */
export function textInkTransform(tools: IArtworkLayerTools, zoom = 1): string {
  const x = (tools.textInkOffsetX ?? 0) * zoom;
  if (!x) return "";
  const skewY =
    tools.skewEnable && !tools.curveEnable ? Math.tan(((tools.skewY || 0) * Math.PI) / 180) : 0;
  return `translate(${x} ${-x * skewY})`;
}
