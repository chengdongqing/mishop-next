// @vitest-environment jsdom
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import { autoFitFontSize } from "@pod/utils/text";
import { layoutParagraph } from "./paragraph-layout";
import { wrappedTextInset } from "./text-sizing";

const canvas = {
  font: "10px Arial",
  letterSpacing: "0px",
  direction: "ltr",
  textAlign: "left",
  textBaseline: "alphabetic",
  measureText(value: string) {
    const font = Number(this.font.match(/[\d.]+(?=px)/)?.[0] ?? 10);
    const width = Array.from(value).length * (font * 0.5 + parseFloat(this.letterSpacing));
    const offset = this.textAlign === "center" ? width / 2 : this.textAlign === "right" ? width : 0;
    return {
      width,
      actualBoundingBoxLeft: offset + font * 0.03,
      actualBoundingBoxRight: width - offset + font * 0.045,
      actualBoundingBoxAscent: font * 0.7,
      actualBoundingBoxDescent: font * 0.3,
    };
  },
};
let svg: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => canvas as unknown as CanvasRenderingContext2D,
  );
  svg = vi.spyOn(document, "createElementNS").mockImplementation(() => {
    throw new Error("SVG measurement is forbidden");
  });
});
afterAll(() => vi.restoreAllMocks());
it.each([
  ["center", "middle", false],
  ["left", "start", false],
  ["right", "end", false],
  ["right", "start", true],
] as const)(
  "measures actual anchored wrapped Canvas ink (%s/%s/RTL %s)",
  (textAlign, textAnchor, rightToLeft) => {
    const text = "alpha beta gamma delta epsilon zeta eta theta";
    const result = autoFitFontSize(text, {
      containerWidth: 358,
      containerHeight: 701,
      maxFontSize: 467,
      fontFamily: "Georgia",
      lineHeight: 1.5,
      strictInk: true,
      textAlign,
      textAnchor,
      rightToLeft,
      strokeWidth: 2,
    });
    expect(result).toBeGreaterThan(35);
    const layout = layoutParagraph(
      canvas as unknown as CanvasRenderingContext2D,
      {
        text,
        width: 358,
        height: 701,
        inset: wrappedTextInset(358, result, 2),
        lineHeight: 1.5,
        manual: false,
        top: false,
        align: textAlign,
      },
      {
        font: `${result}px Georgia`,
        size: result,
        spacing: 0,
        stroke: 2,
        direction: rightToLeft ? "rtl" : "ltr",
        fit: false,
      },
    );
    expect(layout.fits).toBe(true);
    expect(layout.top).toBeGreaterThanOrEqual(1);
    expect(layout.bottom).toBeLessThanOrEqual(700);
    expect(svg).not.toHaveBeenCalled();
  },
);
it("uses native metrics also for the legacy fitting entry point", () => {
  const size = autoFitFontSize("Legacy paragraph text", {
    containerWidth: 300,
    containerHeight: 100,
    maxFontSize: 80,
    lineHeight: 1.5,
  });
  expect(size).toBeGreaterThan(10);
  expect(svg).not.toHaveBeenCalled();
});
