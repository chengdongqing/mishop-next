import { describe, expect, it } from "vite-plus/test";
import {
  continuousEditorZoom,
  fitEditorZoom,
  stepEditorZoom,
  INITIAL_MAX_ZOOM,
  normalizedZoomWheelDelta,
  wheelEditorZoom,
  MAX_WHEEL_ZOOM_PENDING_PIXELS,
  PINCH_ZOOM_DOUBLING_PIXELS,
} from "render-lattice/core";

describe("editor zoom geometry", () => {
  it("fits portrait and landscape artwork within both viewport axes", () => {
    const viewport = { width: 800, height: 400 };
    expect(fitEditorZoom({ width: 100, height: 1000 }, viewport)).toBe(0.32);
    expect(fitEditorZoom({ width: 1600, height: 100 }, viewport)).toBe(0.4);
    expect(fitEditorZoom({ width: 1440, height: 1000 }, viewport)).toBe(0.32);
  });
  it("does not fit absent, zero or invalid dimensions", () => {
    expect(fitEditorZoom(undefined, { width: 100, height: 100 })).toBeUndefined();
    expect(fitEditorZoom({ width: 100, height: 100 }, { width: 100, height: 0 })).toBeUndefined();
    expect(fitEditorZoom({ width: 100, height: NaN }, { width: 100, height: 100 })).toBeUndefined();
  });
  it("caps initial and explicit fit zoom without preventing very large artwork fit", () => {
    expect(fitEditorZoom({ width: 10, height: 10 }, { width: 100, height: 100 })).toBe(5);
    expect(
      fitEditorZoom({ width: 10, height: 10 }, { width: 100, height: 100 }, INITIAL_MAX_ZOOM),
    ).toBe(1.2);
    expect(fitEditorZoom({ width: 10000, height: 10000 }, { width: 100, height: 100 })).toBe(0.008);
  });
  it("steps consistently from preset and fitted values, ignoring floating point noise", () => {
    expect(stepEditorZoom(1, 1)).toBe(1.2);
    expect(stepEditorZoom(1, -1)).toBe(0.75);
    expect(stepEditorZoom(0.9999999999999999, 1)).toBe(1.2);
    expect(stepEditorZoom(5, 1)).toBe(5);
    expect(stepEditorZoom(0.05, -1)).toBe(0.05);
    expect(stepEditorZoom(0.008, 1)).toBe(0.05);
    expect(stepEditorZoom(0.41, -1)).toBe(0.33);
  });
});

describe("held zoom", () => {
  it("uses a relative frame rate and respects limits even on slow frames", () => {
    let zoom = 1;
    for (let i = 0; i < 11; i++) zoom = continuousEditorZoom(zoom, 1, 50);
    expect(zoom).toBeCloseTo(2);
    expect(continuousEditorZoom(2, -1, 50)).toBeLessThan(2);
    expect(continuousEditorZoom(4.99, 1, 50)).toBe(5);
    expect(continuousEditorZoom(0.051, -1, 50)).toBe(0.05);
    expect(continuousEditorZoom(0.008, -1, 50)).toBe(0.008);
    expect(continuousEditorZoom(1, 1, 500)).toBe(continuousEditorZoom(1, 1, 50));
  });
});

describe("wheel and pinch zoom", () => {
  it("normalizes CSS pixels, line and page modes and ignores horizontal movement", () => {
    expect(normalizedZoomWheelDelta(0, 32, 0)).toBe(32);
    expect(normalizedZoomWheelDelta(0, 2, 1)).toBe(32);
    expect(normalizedZoomWheelDelta(0, 0.08, 2, 400)).toBe(32);
    expect(normalizedZoomWheelDelta(100, 0, 0)).toBe(0);
    expect(normalizedZoomWheelDelta(100, 5, 0)).toBe(0);
    expect(normalizedZoomWheelDelta(5, 100, 0)).toBe(100);
    expect(normalizedZoomWheelDelta(0, Infinity, 0)).toBe(0);
    expect(normalizedZoomWheelDelta(0, 100000, 0)).toBe(MAX_WHEEL_ZOOM_PENDING_PIXELS);
    expect(normalizedZoomWheelDelta(0, -PINCH_ZOOM_DOUBLING_PIXELS, 0, 400, true)).toBeCloseTo(
      -550,
    );
    expect(normalizedZoomWheelDelta(0, -2, 1, 400, true)).toBe(-32);
  });
  it("scales exponentially independent of packet cadence", () => {
    expect(wheelEditorZoom(1, -550)).toBe(2);
    expect(wheelEditorZoom(1, 550)).toBe(0.5);
    let zoom = 1;
    for (let i = 0; i < 55; i++) zoom = wheelEditorZoom(zoom, -10);
    expect(zoom).toBeCloseTo(2);
    expect(wheelEditorZoom(zoom, 550)).toBeCloseTo(1);
    expect(
      wheelEditorZoom(1, normalizedZoomWheelDelta(0, -PINCH_ZOOM_DOUBLING_PIXELS, 0, 400, true)),
    ).toBeCloseTo(2);
  });
  it("preserves fitted zoom below 5%, clamps ordinary zoom and supports reversal", () => {
    expect(wheelEditorZoom(0.008, 120)).toBe(0.008);
    expect(wheelEditorZoom(0.008, -55)).toBeCloseTo(0.008 * Math.pow(2, 0.1));
    expect(wheelEditorZoom(0.051, 100)).toBe(0.05);
    expect(wheelEditorZoom(0.05, -55)).toBeGreaterThan(0.05);
    expect(wheelEditorZoom(4.9, -550)).toBe(5);
    expect(wheelEditorZoom(5, 55)).toBeLessThan(5);
  });
});
