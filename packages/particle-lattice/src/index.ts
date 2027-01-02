import { canvasBackend, webgpuBackend, type ParticleBackend } from "./backends.ts";
import {
  loadingParticleData,
  loadingParticleFrame,
  joinLoadingParticles,
  smooth,
  particleIntroFrame,
  introFadeMs,
  sampleDimensions,
  sampleParticles,
  particleStride,
} from "./particles.ts";

export * from "./particles.ts";
export type ParticleSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;
export type ParticleTarget =
  | ParticleSource
  | null
  | {
      sample: null | ((signal: AbortSignal) => Promise<Float32Array | null>);
    };
export interface ParticleOptions {
  onDone?: () => void;
  /** Return undefined while waiting. A null target uses the ambient pattern. */
  poll?: () => ParticleTarget | undefined;
}

export function sampleSource(image: ParticleSource) {
  const size =
    "naturalWidth" in image
      ? sampleDimensions(image.naturalWidth, image.naturalHeight)
      : sampleDimensions(image.width, image.height);
  if (!size) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(image, 0, 0, size.width, size.height);
    return sampleParticles(
      ctx.getImageData(0, 0, size.width, size.height).data,
      size.width,
      size.height,
    );
  } catch {
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function readTarget(target: ParticleTarget, signal: AbortSignal) {
  if (!target) return null;
  if ("sample" in target) return target.sample?.(signal) ?? null;
  if ("decode" in target && !target.complete) await target.decode();
  return signal.aborted ? null : sampleSource(target);
}

/** The caller supplies an empty, positioned host with a nonzero layout size. */
export function startParticles(root: HTMLElement, options: ParticleOptions = {}) {
  const initialOpacity = root.style.opacity;
  const initialWillChange = root.style.willChange;
  root.style.willChange = "opacity";
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  let raf = 0,
    previousPoll = -Infinity,
    preparing = false,
    ended = false;
  let ambient: ParticleBackend | null = null,
    final: ParticleBackend | null = null;
  let recover: (() => boolean) | undefined;
  let finalCanvas: HTMLCanvasElement | null = null,
    started = 0,
    lastProgress = -1,
    lastCanvasOpacity = -1,
    fadeStarted = -1;
  let fadeAnimation: Animation | undefined;
  const born = performance.now();
  const ambientData = loadingParticleData();
  let reduced = preference.matches;
  function makeCanvas() {
    const c = document.createElement("canvas");
    const box = root.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    c.width = Math.max(1, Math.min(1000, Math.round(box.width * ratio)));
    c.height = Math.max(1, Math.min(1000, Math.round(box.height * ratio)));
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    root.append(c);
    return c;
  }
  function beginLoading() {
    ambient = canvasBackend(makeCanvas(), ambientData, loadingParticleFrame);
    ambient?.draw(0);
  }
  if (!reduced) beginLoading();
  function release() {
    if (ended) return;
    ended = true;
    controller.abort();
    cancelAnimationFrame(raf);
    fadeAnimation?.cancel();
    fadeAnimation = undefined;
    ambient?.dispose();
    final?.dispose();
    ambient = final = finalCanvas = null;
    recover = undefined;
    root.replaceChildren();
    preference.removeEventListener("change", motionChange);
  }
  function complete() {
    if (ended) return;
    // Cover opacity is already zero at the end of the compositor fade.
    root.style.opacity = "0";
    release();
    root.dataset.particleStatus = "done";
    root.style.willChange = initialWillChange;
    options.onDone?.();
  }
  async function prepare(media: ParticleTarget) {
    preparing = true;
    if (reduced || !ambient) return complete();
    const sampleController = new AbortController();
    const stopSample = () => sampleController.abort();
    controller.signal.addEventListener("abort", stopSample, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let data: Float32Array | null = null;
    try {
      data = await Promise.race([
        readTarget(media, sampleController.signal),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => {
            sampleController.abort();
            resolve(null);
          }, 1600);
        }),
      ]);
    } catch {
      /* origin or bitmap failure uses the ambient particles instead */
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener("abort", stopSample);
    }
    if (controller.signal.aborted) return;
    const particles = data && data.length >= 120 * particleStride ? data : ambientData;
    finalCanvas = makeCanvas();
    finalCanvas.style.opacity = "0";
    const gpuController = new AbortController();
    const stopGpu = () => gpuController.abort();
    controller.signal.addEventListener("abort", stopGpu, { once: true });
    let gpuTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      final = await Promise.race([
        webgpuBackend(finalCanvas, particles, gpuController.signal, () => {
          if (!ended && !recover?.()) complete();
        }),
        new Promise<null>((resolve) => {
          gpuTimer = setTimeout(() => {
            gpuController.abort();
            resolve(null);
          }, 850);
        }),
      ]);
    } catch {
      final = null;
    } finally {
      clearTimeout(gpuTimer);
      controller.signal.removeEventListener("abort", stopGpu);
    }
    if (controller.signal.aborted) {
      final?.dispose();
      return;
    }
    if (!final) {
      finalCanvas.remove();
      finalCanvas = makeCanvas();
      finalCanvas.style.opacity = "0";
      final = canvasBackend(finalCanvas, particles);
    }
    if (!final) return complete();
    root.dataset.particleBackend = final.name;
    root.dataset.particleCount = String(final.count);
    root.dataset.particleStatus = "assembling";
    started = performance.now();
    const joined = joinLoadingParticles(particles, ambientData, (started - born) / 1000);
    final.replaceParticles(joined);
    if (final.name === "webgpu")
      recover = () => {
        recover = undefined;
        const next = makeCanvas();
        const backend = canvasBackend(next, joined);
        if (!backend) return false;
        const elapsed = performance.now() - started;
        lastProgress = particleIntroFrame(elapsed).progress;
        backend.draw(lastProgress);
        lastCanvasOpacity = smooth(elapsed / 250);
        next.style.opacity = String(lastCanvasOpacity);
        final?.dispose();
        finalCanvas?.remove();
        finalCanvas = next;
        final = backend;
        root.dataset.particleBackend = backend.name;
        root.dataset.particleCount = String(backend.count);
        return true;
      };
  }
  function ready(target: ParticleTarget) {
    if (!ended && !preparing) void prepare(target).catch(complete);
  }
  function draw(now: number) {
    if (ended) return;
    if (!preparing && options.poll && now - previousPoll >= 80) {
      previousPoll = now;
      try {
        const target = options.poll();
        if (target !== undefined) ready(target);
      } catch {
        ready(null);
      }
    }
    if (ended) return;
    try {
      if (!started || now - started < 250) {
        ambient?.draw((now - born) / 1000);
      }
      if (started && final && finalCanvas) {
        const elapsed = now - started;
        const phase = particleIntroFrame(elapsed);
        if (phase.progress !== lastProgress) {
          final.draw(phase.progress);
          lastProgress = phase.progress;
        }
        const canvasOpacity = smooth(elapsed / 250);
        if (canvasOpacity !== lastCanvasOpacity) {
          finalCanvas.style.opacity = String(canvasOpacity);
          lastCanvasOpacity = canvasOpacity;
        }
        if (phase.progress === 1) {
          if (fadeStarted < 0) {
            fadeStarted = now;
            // Retain the final particle frame and let the compositor fade
            // it into the already-mounted media. No repeated GPU draws
            // during this handoff, and no freeze before the fade starts.
            if (typeof root.animate === "function") {
              fadeAnimation = root.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: introFadeMs,
                easing: "ease-in-out",
                fill: "forwards",
              });
              void fadeAnimation.finished.then(complete, () => {});
              return;
            }
          }
          const progress = (now - fadeStarted) / introFadeMs;
          root.style.opacity = String(1 - smooth(progress));
          if (progress >= 1) return complete();
        }
      }
    } catch {
      if (!recover?.()) return complete();
    }
    raf = requestAnimationFrame(draw);
  }
  const motionChange = () => {
    reduced = preference.matches;
    if (reduced && preparing) complete();
    else if (reduced) {
      ambient?.dispose();
      ambient = null;
      root.replaceChildren();
    } else if (!ambient) beginLoading();
  };
  preference.addEventListener("change", motionChange);
  root.dataset.particleStatus = "loading";
  raf = requestAnimationFrame(draw);

  return {
    ready,
    dispose() {
      release();
      root.style.opacity = initialOpacity;
      root.style.willChange = initialWillChange;
      delete root.dataset.particleStatus;
      delete root.dataset.particleBackend;
      delete root.dataset.particleCount;
    },
  };
}
