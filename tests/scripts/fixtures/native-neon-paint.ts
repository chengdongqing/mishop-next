import { prepareNativeNeonPaint } from "@pod/components/ArtworkCanvas/neon-paint";
import { LayerType } from "@pod/enums/layer";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { LayerPaint } from "@pod/components/ArtworkCanvas/paint";

const calls = { svg: 0, blob: 0, fill: 0, stroke: 0, blur: 0, gradient: 0 };
const createElementNS = Document.prototype.createElementNS;
Document.prototype.createElementNS = function (
  this: Document,
  ...args: Parameters<typeof createElementNS>
) {
  if (args[0] === "http://www.w3.org/2000/svg") calls.svg++;
  return Reflect.apply(createElementNS, this, args);
} as typeof createElementNS;
const createObjectURL = URL.createObjectURL;
URL.createObjectURL = function (object) {
  if (object instanceof Blob && object.type.includes("svg")) calls.blob++;
  return createObjectURL.call(URL, object);
};
const fill = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof fill>) {
  calls.fill++;
  Reflect.apply(fill, this, args);
};
const stroke = CanvasRenderingContext2D.prototype.strokeText;
CanvasRenderingContext2D.prototype.strokeText = function (...args: Parameters<typeof stroke>) {
  calls.stroke++;
  Reflect.apply(stroke, this, args);
};
const draw = CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage = function (
  this: CanvasRenderingContext2D,
  ...args: unknown[]
) {
  if (this.filter?.startsWith("blur(")) calls.blur++;
  Reflect.apply(draw, this, args);
} as typeof draw;
const gradient = CanvasRenderingContext2D.prototype.createLinearGradient;
CanvasRenderingContext2D.prototype.createLinearGradient = function (
  ...args: Parameters<typeof gradient>
) {
  calls.gradient++;
  return Reflect.apply(gradient, this, args);
};
const layer = (mode: number): IArtworkLayer => ({
  id: 1,
  layer_id: 1,
  title: "Neon",
  type: LayerType.NEON,
  index_layer: 0,
  index_preview: 0,
  visible: true,
  selectable: true,
  pid: 0,
  property: { neon: { text: "Neon 中文\nLetters", colorCategory: mode } },
  tools: {
    left: 40,
    top: 45,
    width: 310,
    height: 130,
    angle: 6,
    text: "Neon 中文\nLetters",
    fontFamily: "Arial",
    fontSize: 40,
    lineHeight: 1.15,
    textAlign: "center",
    fill: "#ffffff",
    stroke: mode === 18 ? undefined : "#ed25f8",
    strokeEnable: true,
    strokeWidth: 5,
  },
});
const canvas = document.createElement("canvas");
canvas.width = 800;
canvas.height = 420;
document.body.append(canvas);
const ctx = canvas.getContext("2d")!;
function frame(paint: LayerPaint, time: number) {
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.scale(2, 2);
  paint.draw(ctx, time);
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}
const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) =>
  a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);
const alpha = (pixels: Uint8ClampedArray) =>
  pixels.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0);
void (async () => {
  const clocks = [{}, {}, {}, {}];
  const fixed = await prepareNativeNeonPaint(layer(2), { clockKey: clocks[0] });
  const pulse = await prepareNativeNeonPaint(layer(18), { clockKey: clocks[1] });
  const flow = await prepareNativeNeonPaint(layer(19), { clockKey: clocks[2] });
  const spectrum = await prepareNativeNeonPaint(layer(20), { clockKey: clocks[3] });
  const f0 = frame(fixed, 0),
    p0 = frame(pulse, 0),
    r0 = frame(flow, 0),
    s0 = frame(spectrum, 0);
  const first = { ...calls };
  const f1 = frame(fixed, 1000),
    p1 = frame(pulse, 1000),
    r1 = frame(flow, 250),
    s1 = frame(spectrum, 900),
    s2 = frame(spectrum, 1800);
  const p2 = frame(pulse, 2000);
  const next = { ...calls };
  // Reprepare an immutable snapshot without resetting the pulse epoch.
  const replacement = await prepareNativeNeonPaint(layer(18), { clockKey: clocks[1] });
  const continued = frame(replacement, 1000);
  const restarted = await prepareNativeNeonPaint(layer(18), { clockKey: {} });
  const start = frame(restarted, 1000);
  // Ensure editor drag/resize/zoom uses supplied bounds, not the saved tools.
  const moved = await prepareNativeNeonPaint(layer(2), {
    cachedRect: { left: 60, top: 15, width: 200, height: 95, angle: -12 },
    zoom: 0.8,
  });
  const movedPixels = frame(moved, 0);
  const empty = await prepareNativeNeonPaint({
    ...layer(2),
    tools: { ...layer(2).tools, text: "" },
  });
  const emptyPixels = frame(empty, 0);
  Object.assign(window, {
    nativeNeonResult: {
      first,
      next,
      final: { ...calls },
      animated: [fixed.animated, pulse.animated, flow.animated, spectrum.animated],
      visible: [alpha(f0), alpha(p0), alpha(r0), alpha(s0), alpha(movedPixels)],
      fixedDiff: diff(f0, f1),
      pulseDiff: diff(p0, p1),
      flowDiff: diff(r0, r1),
      spectrumDiff: diff(s0, s1),
      spectrumCycle: diff(s0, s2),
      pulseAlpha: [alpha(p0), alpha(p1), alpha(p2)],
      continuingClock: diff(continued, p1),
      restartedClock: diff(start, p0),
      movedDiff: diff(movedPixels, f0),
      emptyAlpha: alpha(emptyPixels),
    },
  });
  [fixed, pulse, flow, spectrum, replacement, restarted, moved, empty].forEach((paint) =>
    paint.dispose?.(),
  );
})();
