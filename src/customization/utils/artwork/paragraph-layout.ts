import { layoutText, measureContext } from "render-lattice/canvas";
import { textFitInset } from "./text-sizing";
export type ParagraphLayout = {
  text: string;
  width: number;
  height: number;
  inset: number;
  lineHeight: number;
  manual: boolean;
  top: boolean;
  align: "left" | "center" | "right";
  skewX?: number;
  skewY?: number;
};

/** Adapt merchant paragraph settings to the same measured layout used by both
 * renderer engines. No hidden DOM or second word-wrap implementation. */
export function layoutParagraph(
  ctx: CanvasRenderingContext2D,
  paragraph: ParagraphLayout,
  options: {
    font: string;
    size: number;
    spacing: number;
    stroke: number;
    direction: "rtl" | "ltr";
    fit?: boolean;
  },
) {
  const {
    width,
    height,
    text,
    inset,
    lineHeight,
    manual,
    top,
    align,
    skewX = 0,
    skewY = 0,
  } = paragraph;
  const { size, font, spacing, stroke, direction, fit = true } = options;
  const family =
    font
      .split(/\d+(?:\.\d+)?px\s+/)
      .pop()
      ?.replace(/^["']|["']$/g, "") || "Arial";
  const sx = Math.tan((skewX * Math.PI) / 180),
    sy = Math.tan((skewY * Math.PI) / 180),
    pad = Math.max(1, stroke / 2 + 0.5);
  const layout = layoutText(
    {
      id: "measure",
      type: "text",
      x: 0,
      y: 0,
      width,
      height,
      text,
      fontFamily: family,
      fontSize: size,
      strokeWidth: stroke,
      letterSpacing: spacing,
      wrap: true,
      autoFit: fit,
      manualWrap: manual,
      align,
      verticalAlign: top ? "top" : "center",
      lineHeight,
      direction,
      paragraphInset: inset,
      paragraphAnchor: "advance",
      paragraphVerticalInset: pad,
      paragraphFitInset: pad,
      paragraphFitTransform: [1, sy, sx, 1 + sx * sy, 0, (-width / 2) * sy],
      paragraphInsetPolicy: { minimum: textFitInset(width), fontRatio: 0.12, extra: stroke },
    },
    ctx,
  );
  return {
    fits: layout.fits,
    font: font.replace(`${size}px `, `${layout.size}px `),
    fontSize: layout.size,
    spacing: layout.spacing,
    lines: layout.lines.map(({ text, x, y }) => ({ text, x, y })),
    top: layout.bounds.top,
    bottom: layout.bounds.bottom,
  };
}
export function paragraphMeasureContext() {
  return measureContext();
}
