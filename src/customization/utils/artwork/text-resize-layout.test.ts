import { describe, expect, it, vi } from "vite-plus/test";
import {
  createEditorStore,
  type EditorEvents,
  selectCurrentLayer,
} from "@pod/stores/artwork/editor-store";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { wrapMeasuredText } from "render-lattice/canvas";
import {
  createTextResizeSession,
  previewTextResize,
  applyTextResizePatch,
} from "./text-resize-layout";
function layer(
  type: "text" | "paragraph" | "neon",
  changes: Partial<IArtworkLayer["tools"]> = {},
): IArtworkLayer {
  return {
    id: 1,
    layer_id: 1,
    type,
    title: type,
    visible: true,
    selectable: true,
    tools: {
      left: 100,
      top: 200,
      width: 1600,
      height: 324,
      angle: 0,
      textAlign: "center",
      originX: "center",
      originY: "center",
      fontSize: 324,
      fontFamily: "Arial",
      text: "Default text",
      ...changes,
    },
    property: {},
  } as IArtworkLayer;
}
const rect = (width: number, height: number) => ({ width, height, left: 100, top: 200, angle: 0 });
const metrics = () => ({
  measure: vi.fn(() => ({ width: 1600, height: 324 })),
  glyphs: vi.fn((): { width: number; height: number; minX?: number; maxX?: number } => ({
    width: 1600,
    height: 300,
  })),
  fit: vi.fn(
    (
      _text: string,
      options: { maxFontSize?: number; containerWidth: number; containerHeight: number },
    ) =>
      Math.max(
        0,
        Math.floor(
          Math.min(
            options.maxFontSize ?? 0,
            options.containerWidth / 8,
            options.containerHeight / 1.5,
          ),
        ),
      ),
  ),
});
describe("native shared text resizing", () => {
  it("first drag correctly scales a font from a stale oversized selection box; rapid frames never compound", () => {
    const base = layer("text", { width: 2489, height: 498 });
    const m = metrics();
    const session = createTextResizeSession(base, m);
    const first = session.layout(rect(2489, 498));
    expect(first.fontSize).toBeCloseTo(495.99, 1);
    for (let i = 0; i < 30; i++) session.layout(rect(1600 + i * 30, 324 + i * 6));
    const final = session.layout(rect(3200, 648));
    expect(final.fontSize).toBeCloseTo(645.4, 1);
    expect(m.measure).toHaveBeenCalledTimes(1);
    expect(m.glyphs).toHaveBeenCalledTimes(1);
    expect(m.fit).not.toHaveBeenCalled();
    expect(base.tools.fontSize).toBe(324);
    const preview = previewTextResize(base, final);
    const saved = structuredClone(base);
    applyTextResizePatch(saved, final);
    expect(preview).toEqual(saved);
    expect(saved.tools.width).toBe(3200);
  });
  it("single-line fits extreme aspect and actual measured font extents/descenders", () => {
    const base = layer("text", { fontFamily: "Tall Display", strokeEnable: true, strokeWidth: 20 });
    const m = metrics();
    m.glyphs.mockReturnValue({ width: 2000, height: 500 });
    const session = createTextResizeSession(base, m);
    expect(session.layout(rect(3200, 120)).fontSize).toBeCloseTo(63.5, 1);
    expect(session.layout(rect(500, 648)).fontSize).toBeCloseTo(77.43, 1);
    expect(session.layout(rect(1, 1)).actualFontSize).toBe(0);
    expect(m.glyphs).toHaveBeenCalledWith(base, "Default text", 324);
  });
  it.each(["paragraph", "neon"] as const)(
    "grows and shrinks %s maximum and actual wrapped font using the same gesture",
    (type) => {
      const base = layer(type, {
        width: 600,
        height: 120,
        fontSize: 80,
        __fontSize: 70,
        text: "A long wrapped text",
      });
      const m = metrics();
      const session = createTextResizeSession(base, m);
      const larger = session.layout(rect(1200, 240));
      expect(larger.fontSize).toBe(150);
      expect(larger.actualFontSize).toBe(150);
      const second = session.layout(rect(1200, 240));
      expect(second).toEqual(larger);
      expect(m.fit).toHaveBeenCalledTimes(1);
      expect(session.layout(rect(300, 60)).fontSize).toBe(37);
      expect(session.layout(rect(3, 1)).actualFontSize).toBe(0);
      expect(m.measure).not.toHaveBeenCalled();
    },
  );
  it("auto-scale width and actual font are consistent, source untouched, degenerate size rejected", () => {
    const base = layer("text", { __fontSize: 162 });
    base.property.base_text = { scaleOn: true, fixedWidth: 800 } as NonNullable<
      IArtworkLayer["property"]["base_text"]
    >;
    const session = createTextResizeSession(base, metrics());
    const larger = session.layout(rect(3200, 648));
    expect(larger.fixedWidth).toBeCloseTo(1593.58, 1);
    expect(larger.actualFontSize).toBeCloseTo(322.7, 1);
    expect(session.layout(rect(0, 648)).fontSize).toBe(324);
    expect(base.property.base_text.fixedWidth).toBe(800);
  });
});

it("Zustand keeps fast frames transient, commits once, and undo/redo restores both font and bounds", () => {
  const base = layer("text", { width: 1600, height: 324 });
  const untouched = { ...layer("neon"), id: 2, layer_id: 2 };
  const events = {
    updateEvent$: { emit: vi.fn() },
    alignEvent$: { emit: vi.fn() },
    layerEvent$: { emit: vi.fn() },
  } as unknown as EditorEvents;
  const store = createEditorStore(events);
  const actions = store.getState().actions;
  actions.reset(
    {
      id: 1,
      width: 4050,
      high: 4650,
      templates: [{ id: 1, layers: [base, untouched] }],
      plan_config: {},
    } as unknown as IArtwork,
    "1",
  );
  const initial = store.getState().artwork;
  const other = initial?.templates[0].layers[1];
  const session = createTextResizeSession(selectCurrentLayer(store.getState())!, metrics());
  actions.beginGesture();
  for (let i = 1; i <= 30; i++)
    actions.setTextResize(session.layout(rect(1600 + i * 30, 324 + i * 6)));
  expect(store.getState().artwork).toBe(initial);
  expect(store.getState().canUndo).toBe(false);
  const patch = session.layout(rect(3200, 648));
  actions.editLayer(1, (draft) => applyTextResizePatch(draft, patch));
  actions.setTextResize(null);
  actions.setRect(null);
  actions.endGesture();
  actions.flushHistory();
  expect(selectCurrentLayer(store.getState())?.tools.fontSize).toBeCloseTo(645.4, 1);
  expect(store.getState().artwork?.templates[0].layers[1]).toBe(other);
  expect(store.getState().canUndo).toBe(true);
  actions.undo();
  expect(store.getState().artwork?.templates[0].layers[0].tools).toEqual(base.tools);
  expect(store.getState().canUndo).toBe(false);
  actions.redo();
  expect(store.getState().artwork?.templates[0].layers[0].tools.width).toBe(3200);
  expect(store.getState().artwork?.templates[0].layers[0].tools.fontSize).toBeCloseTo(645.4, 1);
  actions.dispose();
});

it("narrow tall wraps instead of staying on one line; repeated shrink-grow recovers without ratcheting", () => {
  const base = layer("paragraph", {
    width: 600,
    height: 120,
    fontSize: 80,
    text: "alpha beta gamma delta",
  });
  const measurement = metrics();
  measurement.fit = vi.fn((text, options) => {
    for (let font = Math.floor(options.maxFontSize || 1); font >= 1; font--) {
      const measure = (value: string) => (Array.from(value).length * font) / 2;
      const lines = wrapMeasuredText(text, options.containerWidth, measure);
      if (
        lines.every((line) => measure(line) <= options.containerWidth) &&
        lines.length * font * 1.5 <= options.containerHeight
      )
        return font;
    }
    return 0;
  });
  const narrowTall = rect(160, 600);
  const wideShort = rect(600, 30);
  const first = createTextResizeSession(base, measurement).layout(narrowTall);
  expect(first.actualFontSize).toBeGreaterThan(30);
  const lines = wrapMeasuredText(
    "alpha beta gamma delta",
    160,
    (value) => (value.length * first.actualFontSize!) / 2,
  );
  expect(lines.length).toBeGreaterThan(1);
  applyTextResizePatch(base, first);
  const shrunk = createTextResizeSession(base, measurement).layout(wideShort);
  expect(shrunk.actualFontSize).toBeLessThan(first.actualFontSize!);
  applyTextResizePatch(base, shrunk);
  const restored = createTextResizeSession(base, measurement).layout(narrowTall);
  expect(restored.actualFontSize).toBe(first.actualFontSize);
  // Explicit user-entered cap remains a cap even if the box becomes huge.
  base.tools.fontSizeMode = "fixed";
  base.tools.fontSize = 24;
  expect(createTextResizeSession(base, measurement).layout(rect(2000, 2000)).actualFontSize).toBe(
    24,
  );
  expect(createTextResizeSession(base, measurement).layout(rect(40, 20)).fontSize).toBe(24);
});
it("preserves graphemes, long tokens, spaces and intentional newlines", () => {
  const measure = (s: string) =>
    Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)).length * 10;
  expect(wrapMeasuredText("alpha beta gamma", 50, measure)).toEqual(["alpha", "beta", "gamma"]);
  expect(wrapMeasuredText("ABCDEFGHIJ", 30, measure)).toEqual(["ABC", "DEF", "GHI", "J"]);
  expect(wrapMeasuredText("猫猫猫猫猫", 20, measure)).toEqual(["猫猫", "猫猫", "猫"]);
  expect(wrapMeasuredText("👨‍👩‍👦👩‍❤️‍💋‍👩", 10, measure)).toEqual(["👨‍👩‍👦", "👩‍❤️‍💋‍👩"]);
  expect(wrapMeasuredText("A\n\nB", 50, measure)).toEqual(["A", "", "B"]);
});

it("reserves a subpixel safety margin without materially shrinking exact glyph bounds", () => {
  const b = layer("text", { fontSize: 100, width: 1000, height: 100 });
  const m = metrics();
  m.measure.mockReturnValue({ width: 1000, height: 100 });
  m.glyphs.mockReturnValue({ width: 1001, height: 101 });
  const p = createTextResizeSession(b, m).layout(rect(2002, 202));
  expect(p.fontSize).toBeLessThan(200);
  expect(p.fontSize).toBeGreaterThan(197);
  expect((1001 * p.fontSize) / 100).toBeLessThan(2002);
  expect((101 * p.fontSize) / 100).toBeLessThan(202);
});

it("left/right italic ink overhang gets a correctly signed local inset", () => {
  const m = metrics();
  const left = layer("text", { textAlign: "left", fontSize: 100, width: 1000, height: 100 });
  m.measure.mockReturnValue({ width: 1000, height: 100 });
  m.glyphs.mockReturnValue({ width: 1008, height: 100, minX: -8, maxX: 1000 });
  const l = createTextResizeSession(left, m).layout(rect(2016, 200));
  const scale = l.fontSize / 100;
  expect(-8 * scale + l.inkOffsetX!).toBeGreaterThan(0);
  expect(1000 * scale + l.inkOffsetX!).toBeLessThan(2016);
  const right = layer("text", { textAlign: "right", fontSize: 100, width: 1000, height: 100 });
  m.glyphs.mockReturnValue({ width: 1008, height: 100, minX: -1000, maxX: 8 });
  const r = createTextResizeSession(right, m).layout(rect(2016, 200));
  expect((8 * r.fontSize) / 100 + r.inkOffsetX!).toBeLessThan(0);
  expect((-1000 * r.fontSize) / 100 + r.inkOffsetX!).toBeGreaterThan(-2016);
});
it("long unbroken strings use bounded probes, not quadratic giant substrings", () => {
  let measured = 0;
  const probes: number[] = [];
  const lines = wrapMeasuredText("A".repeat(2000), 5, (value) => {
    measured++;
    probes.push(value.length);
    return value.length;
  });
  expect(lines).toHaveLength(400);
  // One initial whole-token probe is necessary; only subsequent prefixes
  // are measured exponentially (never repeatedly slicing the entire tail).
  expect(probes.filter((length) => length > 8)).toEqual([2000]);
  // Identical prefixes are cached for the whole wrap.
  expect(measured).toBeLessThan(10);
});
