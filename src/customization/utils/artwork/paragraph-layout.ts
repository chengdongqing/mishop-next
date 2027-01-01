import { wrapMeasuredText } from "./wrap-measured-text";
import { wrappedTextInset } from "./text-sizing";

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

/** One alphabetic baseline model for SVG and Canvas. Place the actual ink
 * block, not the nominal line box: a tall first-line dy otherwise adds a
 * second ascent and can push the last line outside the frame. */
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
    text,
    width,
    height,
    inset,
    lineHeight,
    manual,
    top,
    align,
    skewX = 0,
    skewY = 0,
  } = paragraph;
  const { font, size, spacing, stroke, direction, fit = true } = options;
  const pad = Math.max(1, stroke / 2 + 0.5);
  const anchor = align === "center" ? "center" : align === "right" ? "right" : "left";
  const tx = Math.tan((skewX * Math.PI) / 180),
    ty = Math.tan((skewY * Math.PI) / 180);
  function at(fontSize: number) {
    const candidateFont = font.replace(`${size}px `, `${fontSize}px `);
    const candidateSpacing = (spacing * fontSize) / Math.max(size, 0.01);
    ctx.font = candidateFont;
    ctx.direction = direction;
    ctx.textAlign = anchor;
    ctx.textBaseline = "alphabetic";
    const nativeSpacing = "letterSpacing" in ctx;
    if (nativeSpacing) ctx.letterSpacing = `${candidateSpacing}px`;
    function measure(line: string) {
      const m = ctx.measureText(line);
      const extra =
        nativeSpacing || !candidateSpacing
          ? 0
          : Math.max(0, Array.from(line).length - 1) * candidateSpacing;
      const width = Math.max(0, m.width + extra);
      const fraction = anchor === "center" ? 0.5 : anchor === "right" ? 1 : 0;
      const left = Number.isFinite(m.actualBoundingBoxLeft)
        ? m.actualBoundingBoxLeft + extra * fraction
        : width * fraction;
      const right = Number.isFinite(m.actualBoundingBoxRight)
        ? m.actualBoundingBoxRight + extra * (1 - fraction)
        : width * (1 - fraction);
      return {
        width,
        left,
        right,
        ascent: m.actualBoundingBoxAscent,
        descent: m.actualBoundingBoxDescent,
      };
    }
    const innerInset = Math.min(inset, wrappedTextInset(width, fontSize, stroke));
    const x = align === "center" ? width / 2 : align === "right" ? width - innerInset : innerInset;
    const dy = fontSize * Math.max(0.1, lineHeight);
    const lines = manual
      ? text.split("\n")
      : wrapMeasuredText(text, Math.max(1, width - 2 * innerInset), (line) => {
          const metrics = measure(line);
          return Math.max(metrics.width, metrics.left + metrics.right);
        });
    const boxes = lines.map((line, i) => {
      const metrics = measure(line);
      const asc = Number.isFinite(metrics.ascent) ? metrics.ascent : fontSize * 0.7;
      const desc = Number.isFinite(metrics.descent) ? metrics.descent : fontSize * 0.3;
      return {
        line,
        y: i * dy,
        asc,
        desc,
        left: x - metrics.left,
        right: x + metrics.right,
      };
    });
    const inkTop = Math.min(0, ...boxes.map((box) => box.y - box.asc));
    const inkBottom = Math.max(0, ...boxes.map((box) => box.y + box.desc));
    const offset = top ? pad - inkTop : (height - (inkBottom - inkTop)) / 2 - inkTop;
    const inside = boxes.every((box) =>
      [box.left, box.right].every((px) =>
        [box.y + offset - box.asc, box.y + offset + box.desc].every((py) => {
          const sx = px + py * tx;
          const sy = py + (sx - width / 2) * ty;
          return (
            sx >= pad - 0.01 &&
            sx <= width - pad + 0.01 &&
            sy >= pad - 0.01 &&
            sy <= height - pad + 0.01
          );
        }),
      ),
    );
    return {
      fits: inside,
      font: candidateFont,
      fontSize,
      spacing: candidateSpacing,
      lines: boxes.map((box) => ({ text: box.line, x, y: box.y + offset })),
      top: inkTop + offset,
      bottom: inkBottom + offset,
    };
  }
  let result = at(size);
  if (fit && !result.fits && size > 0.5 && width > 0 && height > 0) {
    let low = 0.5,
      high = size;
    result = at(low);
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      const candidate = at(mid);
      if (candidate.fits) {
        low = mid;
        result = candidate;
      } else high = mid;
    }
  }
  return result;
}
let measure: CanvasRenderingContext2D | null | undefined;
export function paragraphMeasureContext() {
  if (measure === undefined) measure = document.createElement("canvas").getContext("2d");
  return measure;
}
