// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vite-plus/test";
import { startParticles, introDurationMs } from "../src/index";

function mount(reduced = false) {
  vi.useFakeTimers();
  const media = Object.assign(new EventTarget(), { matches: reduced });
  vi.stubGlobal("matchMedia", () => media);
  const context = { beginPath() {}, arc() {}, fill() {}, fillRect() {} };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  const host = document.createElement("div");
  const onDone = vi.fn();
  return { host, onDone, media, ...startParticles(host, { onDone }) };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("keeps loading until ready and runs a full Canvas fallback timeline exactly once", async () => {
  const intro = mount();
  await vi.advanceTimersByTimeAsync(3000);
  expect(intro.host.dataset.particleStatus).toBe("loading");
  intro.ready(null);
  intro.ready(null);
  await vi.advanceTimersByTimeAsync(introDurationMs - 1);
  expect(intro.host.dataset.particleBackend).toBe("canvas2d");
  expect(intro.onDone).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(50);
  expect(intro.onDone).toHaveBeenCalledTimes(1);
  expect(intro.host.childElementCount).toBe(0);
  intro.dispose();
  expect(intro.host.style.opacity).toBe("");
});
it("aborts capture without revealing stale media", async () => {
  const intro = mount();
  const abort = vi.fn();
  intro.ready({
    sample: (signal) =>
      new Promise((resolve) =>
        signal.addEventListener("abort", () => {
          abort();
          resolve(null);
        }),
      ),
  });
  intro.dispose();
  intro.dispose();
  await vi.advanceTimersByTimeAsync(4000);
  expect(abort).toHaveBeenCalledOnce();
  expect(intro.host.childElementCount).toBe(0);
  expect(intro.onDone).not.toHaveBeenCalled();
});
it("waits for readiness without animating under reduced motion", () => {
  const intro = mount(true);
  expect(intro.host.childElementCount).toBe(0);
  expect(intro.onDone).not.toHaveBeenCalled();
  intro.ready(null);
  expect(intro.onDone).toHaveBeenCalledOnce();
  intro.dispose();
});
