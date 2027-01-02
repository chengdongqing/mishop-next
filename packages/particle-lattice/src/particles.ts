/** A sampled particle is three vec4s, shared verbatim by the CPU and WGSL. */
export const particleStride = 12;
export const sampleResolution = 152;
export const introAssemblyMs = 1400;
export const introHoldMs = 0;
export const introFadeMs = 400;
export const introDurationMs = introAssemblyMs + introHoldMs + introFadeMs;
export const cpuParticleLimit = 3200;
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export const smooth = (n: number) => {
  const x = clamp01(n);
  return x * x * (3 - 2 * x);
};

/** The fully converged particles immediately crossfade to the original photo. */
export function particleIntroFrame(elapsed: number) {
  return {
    progress: clamp01(elapsed / introAssemblyMs),
    opacity: 1 - smooth((elapsed - introAssemblyMs - introHoldMs) / introFadeMs),
    done: elapsed >= introDurationMs,
  };
}

/** Preserve the original image's aspect ratio, color and transparency. White
 * gallery background pixels do not become particles. No remote data is read
 * here; the caller provides a bounded, origin-clean raster. */
export function sampleParticles(rgba: Uint8ClampedArray, width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > sampleResolution ||
    height > sampleResolution ||
    rgba.length !== width * height * 4
  )
    return new Float32Array();
  const data: number[] = [];
  let seed = 0x3f99b175;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const unit = 1 / Math.max(width, height);
  const left = (1 - width * unit) / 2,
    top = (1 - height * unit) / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] / 255;
      const r = rgba[i] / 255,
        g = rgba[i + 1] / 255,
        b = rgba[i + 2] / 255;
      // The gallery surface is white; skip transparent/near-white background.
      if (a < 0.08 || (1 - Math.min(r, g, b)) * a < 0.035) continue;
      const tx = left + (x + 0.5) * unit,
        ty = top + (y + 0.5) * unit;
      const angle = random() * Math.PI * 2;
      const distance = 0.19 + random() * 0.37;
      const sx = tx + Math.cos(angle) * distance,
        sy = ty + Math.sin(angle) * distance;
      data.push(
        sx,
        sy,
        tx,
        ty,
        r,
        g,
        b,
        a,
        random() * 0.29,
        (random() - 0.5) * 0.9,
        unit * (0.44 + random() * 0.13),
        random(),
      );
    }
  }
  return new Float32Array(data);
}

/** Before the product pixels are known, render the same fine sampled-particle
 * cloud, without a separate large-dot spiral or solid loader shape. */
export function loadingParticleData() {
  const size = sampleResolution;
  const rgba = new Uint8ClampedArray(size * size * 4);
  let seed = 0x91c8ae72;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5,
        dy = (y + 0.5) / size - 0.5;
      // Soft stochastic cloud has no rectangular boundary or settled shape.
      if (random() > 0.36 * Math.exp(-10 * (dx * dx + dy * dy))) continue;
      const i = (y * size + x) * 4;
      const gray = 120 + Math.round(random() * 65);
      rgba.set([gray, gray, gray, 210], i);
    }
  const data = sampleParticles(rgba, size, size);
  for (let offset = 0; offset < data.length; offset += particleStride) data[offset + 10] *= 0.55; // same tiny visible dot size as the GPU product particles
  return data;
}

/** Independent, continuously moving particles. Time is in seconds, not a
 * convergence progress value: the loading cloud never settles into a shape. */
export function loadingParticleFrame(data: Float32Array, offset: number, seconds: number) {
  const seed = data[offset + 11];
  const phase = seed * Math.PI * 2;
  const speed = 0.65 + data[offset + 8] * 2.8;
  const t = seconds * speed;
  return {
    x: data[offset + 2] + 0.13 * Math.sin(phase + t) + 0.055 * Math.cos(2.3 * t + phase),
    y:
      data[offset + 3] +
      0.12 * Math.cos(phase * 1.7 + t * 1.21) +
      0.045 * Math.sin(t * 2.1 - phase),
    radius: data[offset + 10] * (0.7 + 0.16 * Math.sin(t + phase)),
    alpha: data[offset + 7] * (0.61 + 0.18 * Math.cos(t + phase)),
  };
}

/** Start the real image particles exactly where the loading particles are
 * moving now. Their destination coordinates and colors remain the original
 * sampled product. This removes the second scatter/restart. */
export function joinLoadingParticles(target: Float32Array, loading: Float32Array, seconds: number) {
  const output = new Float32Array(target);
  const count = Math.floor(loading.length / particleStride);
  if (!count) return output;
  const positions = Array.from({ length: count }, (_, i) =>
    loadingParticleFrame(loading, i * particleStride, seconds),
  );
  for (let i = 0; i < output.length / particleStride; i++) {
    const offset = i * particleStride;
    const p = positions[(Math.imul(i, 2654435761) >>> 0) % count];
    output[offset] = p.x;
    output[offset + 1] = p.y;
    output[offset + 8] *= 0.2;
    output[offset + 9] *= 0.55;
  }
  return output;
}

/** The CPU fallback and WGSL compute kernel use the same analytic trajectory. */
export function particleFrame(data: Float32Array, offset: number, progress: number) {
  const delay = data[offset + 8];
  const t = clamp01((progress - delay) / (1 - delay));
  const eased = 1 - (1 - t) ** 3;
  const dx = data[offset + 2] - data[offset],
    dy = data[offset + 3] - data[offset + 1];
  const swirl = Math.sin(Math.PI * t) * (1 - t) * data[offset + 9];
  return {
    x: data[offset] + dx * eased - dy * swirl,
    y: data[offset + 1] + dy * eased + dx * swirl,
    radius: data[offset + 10] * (0.56 + 0.55 * eased),
    alpha: data[offset + 7] * (0.22 + 0.78 * smooth(t)),
  };
}

export function sampleDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const scale = sampleResolution / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function sparseParticles(data: Float32Array, max = cpuParticleLimit) {
  const count = Math.floor(data.length / particleStride);
  if (count <= max) return data;
  const result = new Float32Array(max * particleStride);
  for (let n = 0; n < max; n++) {
    const i = Math.floor(((n + 0.5) * count) / max) * particleStride;
    result.set(data.subarray(i, i + particleStride), n * particleStride);
  }
  return result;
}
