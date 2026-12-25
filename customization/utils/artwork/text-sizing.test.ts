import { describe, expect, it } from "vite-plus/test";
import { defaultTextScale, resizedTextLimit } from "./text-sizing";
describe("logical text size", () => {
  it("keeps new layers proportionate to 4050x4650 and smaller canvases", () => {
    expect(defaultTextScale({ width: 4050, height: 4650 })).toBe(4.05);
    expect(defaultTextScale({ width: 500, height: 400 })).toBe(0.4);
    expect(80 * defaultTextScale({ width: 4050, height: 4650 })).toBe(324);
    expect(50 * defaultTextScale({ width: 4050, height: 4650 })).toBe(202.5);
    expect(defaultTextScale({ width: 1000, height: 1500 })).toBe(1);
  });
  it("allows paragraph/neon font limit to grow, not only shrink", () => {
    const start = { width: 600, height: 120 };
    const end = { width: 1200, height: 240 };
    expect(resizedTextLimit(80, start, end)).toBe(160);
    expect(resizedTextLimit(160, end, start)).toBe(80);
    expect(resizedTextLimit(80, start, { ...start, width: 1200 })).toBe(80);
    expect(resizedTextLimit(80, start, { width: 300, height: 60 })).toBe(40);
  });
});
