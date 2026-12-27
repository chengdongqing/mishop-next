// @vitest-environment jsdom
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import { autoFitFontSize } from "@pod/utils/text";
import { wrappedTextInset } from "./text-sizing";
type Sample = {
  font: number;
  anchor: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
};
const samples: Sample[] = [];
const canvas = {
  font: "10px Arial",
  letterSpacing: "0px",
  measureText(value: string) {
    const font = parseFloat(this.font);
    const width = Array.from(value).length * font * 0.5;
    return { width, actualBoundingBoxLeft: font * 0.03, actualBoundingBoxRight: width };
  },
};
const descriptor = Object.getOwnPropertyDescriptor(SVGElement.prototype, "getBBox");
beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => canvas as unknown as CanvasRenderingContext2D,
  );
  Object.defineProperty(SVGElement.prototype, "getBBox", {
    configurable: true,
    value: function (this: SVGElement) {
      const font = Number(this.getAttribute("font-size")?.replace("px", ""));
      const anchor = this.getAttribute("text-anchor") || "start";
      const rtl = this.getAttribute("direction") === "rtl";
      let effective = anchor;
      if (rtl) effective = anchor === "start" ? "end" : anchor === "end" ? "start" : anchor;
      let y = 0;
      const boxes = Array.from(this.querySelectorAll("tspan")).map((t) => {
        y += parseFloat(t.getAttribute("dy") || "0");
        const x = Number(t.getAttribute("x"));
        const advance = (t.textContent?.length ?? 0) * font * 0.5;
        const start =
          x - (effective === "middle" ? advance / 2 : effective === "end" ? advance : 0);
        return {
          left: start - font * 0.03,
          right: start + advance + font * 0.045,
          top: y - font * 0.7,
          bottom: y + font * 0.3,
        };
      });
      const left = Math.min(...boxes.map((b) => b.left)),
        right = Math.max(...boxes.map((b) => b.right)),
        top = Math.min(...boxes.map((b) => b.top)),
        bottom = Math.max(...boxes.map((b) => b.bottom));
      samples.push({ font, anchor, left, right, top, bottom });
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
  });
});
afterAll(() => {
  vi.restoreAllMocks();
  if (descriptor) Object.defineProperty(SVGElement.prototype, "getBBox", descriptor);
  else Reflect.deleteProperty(SVGElement.prototype, "getBBox");
});
it.each([
  ["center", "middle", false],
  ["left", "start", false],
  ["right", "end", false],
  ["right", "start", true],
] as const)(
  "measures actual anchored wrapped ink (%s/%s/RTL %s)",
  (textAlign, textAnchor, rightToLeft) => {
    samples.length = 0;
    const result = autoFitFontSize("alpha beta gamma delta epsilon zeta eta theta", {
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
    const accepted = samples.findLast((sample) => sample.font === result)!;
    expect(accepted.anchor).toBe(textAnchor);
    const safety = Math.max(1, result * 0.04);
    expect(accepted.left - 2).toBeGreaterThanOrEqual(safety);
    expect(accepted.right + 2).toBeLessThanOrEqual(358 - safety);
    expect(accepted.top - 2).toBeGreaterThanOrEqual(safety);
    expect(accepted.bottom + 2).toBeLessThanOrEqual(701 - safety);
    expect(wrappedTextInset(358, result, 2)).toBeGreaterThan(safety);
  },
);
