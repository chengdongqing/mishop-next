import { expect, it } from "vite-plus/test";
import {
  sampleDimensions,
  sampleParticles,
  particleStride,
  particleFrame,
  sparseParticles,
  cpuParticleLimit,
  particleIntroFrame,
  loadingParticleData,
  loadingParticleFrame,
  joinLoadingParticles,
  introDurationMs,
  introAssemblyMs,
  introFadeMs,
} from "../src/particles";

it("preserves aspect ratio, excludes transparent white pixels and retains deterministic colors", () => {
  expect(sampleDimensions(1000, 500)).toEqual({ width: 152, height: 76 });
  expect(sampleDimensions(500, 1000)).toEqual({ width: 76, height: 152 });
  expect(sampleDimensions(0, 10)).toBeNull();
  const rgba = new Uint8ClampedArray([
    255, 255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 255, 0, 0, 255, 255,
  ]);
  const data = sampleParticles(rgba, 2, 2);
  expect(data.length).toBe(2 * particleStride);
  expect(data).toEqual(sampleParticles(rgba, 2, 2));
  expect(data.slice(4, 8)).toEqual(new Float32Array([1, 0, 0, 1]));
  for (let i = 0; i < data.length; i += particleStride) {
    const start = particleFrame(data, i, 0),
      end = particleFrame(data, i, 1);
    expect(start.x).toBeCloseTo(data[i]);
    expect(start.y).toBeCloseTo(data[i + 1]);
    expect(end.x).toBeCloseTo(data[i + 2]);
    expect(end.y).toBeCloseTo(data[i + 3]);
    expect(end.alpha).toBeCloseTo(data[i + 7]);
  }
});
it("limits the CPU fallback without losing the complete sampling span", () => {
  const pixels = new Uint8ClampedArray(152 * 152 * 4);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  const data = sampleParticles(pixels, 152, 152);
  const sparse = sparseParticles(data);
  expect(data.length / particleStride).toBe(152 * 152);
  expect(sparse.length / particleStride).toBe(cpuParticleLimit);
  expect(sparse[3]).toBeLessThan(0.02);
  expect(sparse[sparse.length - particleStride + 3]).toBeGreaterThan(0.98);
});

it("crossfades immediately after convergence and finishes only after the full timeline", () => {
  expect(particleIntroFrame(0)).toEqual({ progress: 0, opacity: 1, done: false });
  expect(particleIntroFrame(introAssemblyMs)).toEqual({ progress: 1, opacity: 1, done: false });
  expect(particleIntroFrame(introAssemblyMs + introFadeMs / 2)).toEqual({
    progress: 1,
    opacity: 0.5,
    done: false,
  });
  expect(particleIntroFrame(introDurationMs)).toEqual({ progress: 1, opacity: 0, done: true });
});

it("loads with fine particles from the same sampling algorithm instead of large decorative dots", () => {
  const data = loadingParticleData();
  expect(data).toEqual(loadingParticleData());
  expect(data.length / particleStride).toBeGreaterThan(1000);
  expect(data.length / particleStride).toBeLessThan(cpuParticleLimit);
  for (let i = 0; i < data.length; i += particleStride) expect(data[i + 10]).toBeLessThan(0.0022);
});

it("never settles the loading cloud and starts convergence from its current particle locations", () => {
  const loading = loadingParticleData();
  const early = loadingParticleFrame(loading, 0, 0.3);
  const late = loadingParticleFrame(loading, 0, 1.1);
  expect(Math.hypot(early.x - late.x, early.y - late.y)).toBeGreaterThan(0.01);
  const target = sampleParticles(new Uint8ClampedArray([220, 40, 20, 255, 0, 20, 60, 255]), 2, 1);
  const joined = joinLoadingParticles(target, loading, 1.1);
  expect(joined[0]).toBeCloseTo(late.x);
  expect(joined[1]).toBeCloseTo(late.y);
  expect(joined.slice(2, 8)).toEqual(target.slice(2, 8));
  expect(particleFrame(joined, 0, 1).x).toBeCloseTo(target[2]);
  expect(particleFrame(joined, 0, 1).y).toBeCloseTo(target[3]);
});
