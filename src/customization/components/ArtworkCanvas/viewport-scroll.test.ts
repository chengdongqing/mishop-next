// @vitest-environment jsdom
import { expect, it, vi } from "vite-plus/test";
import {
  bindRasterViewport,
  interactiveRasterViewport,
  markViewportFrame,
  releaseViewportPresentation,
  viewportCoversScroll,
} from "render-lattice/canvas";
import { captureVisualFrame } from "render-lattice/editor";
it("reuses a full-resolution tile for small scrolls and refreshes at its edge", () => {
  vi.stubGlobal("devicePixelRatio", 2);
  const viewport = document.createElement("div"),
    host = document.createElement("div"),
    canvas = document.createElement("canvas");
  viewport.append(host);
  host.append(canvas);
  Object.defineProperties(viewport, {
    clientWidth: { value: 600 },
    clientHeight: { value: 500 },
    clientLeft: { value: 0 },
    clientTop: { value: 0 },
  });
  let x = 0,
    y = 0;
  viewport.getBoundingClientRect = () => new DOMRect(0, 0, 600, 500);
  host.getBoundingClientRect = () => new DOMRect(-x, -y, 3000, 3000);
  const interaction = {
    padding: 0,
    viewportOffsetX: 0,
    viewportOffsetY: 0,
    scale: 3,
    setPresentationScale() {},
  };
  try {
    bindRasterViewport(canvas, host, viewport);
    const first = interactiveRasterViewport(canvas, interaction, false);
    markViewportFrame(canvas, interaction, first);
    x = 60;
    y = 55;
    expect(viewportCoversScroll(canvas, interaction)).toBe(true);
    expect(interactiveRasterViewport(canvas, interaction, false)).toEqual(first);
    x = 530;
    y = 420;
    expect(viewportCoversScroll(canvas, interaction)).toBe(false);
    const next = interactiveRasterViewport(canvas, interaction, false);
    expect(next.x).toBeGreaterThan(200);
    expect(next.y).toBeGreaterThan(100);
    expect(next.rasterWidth * next.rasterHeight * 4).toBeLessThan(12_000_000);
  } finally {
    releaseViewportPresentation(canvas);
    vi.unstubAllGlobals();
  }
});
it("preserves an externally referenced SVG source in an inert engine-transition snapshot", () => {
  const host = document.createElement("div"),
    source = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  source.id = "artwork_test_model";
  source.innerHTML =
    '<defs><linearGradient id="testGradient"/></defs><rect fill="url(#testGradient)" width="10" height="10"/>';
  host.innerHTML = '<svg><use href="#artwork_test_model"/></svg>';
  document.body.append(source, host);
  try {
    const snapshot = captureVisualFrame(host);
    const href = snapshot.querySelector("use")!.getAttribute("href")!;
    expect(href).not.toBe("#artwork_test_model");
    const retained = [...snapshot.querySelectorAll("[id]")].find((el) => "#" + el.id === href);
    expect(retained).not.toBeUndefined();
    expect(retained?.querySelector("rect")?.getAttribute("fill")).not.toBe("url(#testGradient)");
  } finally {
    source.remove();
    host.remove();
  }
});
