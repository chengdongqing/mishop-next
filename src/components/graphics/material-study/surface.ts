export type Finish = "brushed" | "titanium" | "holographic";
export type Light = { x: number; y: number };

export const finishes: readonly Finish[] = ["brushed", "titanium", "holographic"];
export const initialLight: Light = { x: -0.35, y: -0.35 };
const clamp = (n: number) => Math.max(-1, Math.min(1, Number.isFinite(n) ? n : 0));
const colors: Record<Finish, readonly [number, number, number]> = {
  brushed: [0.62, 0.68, 0.74],
  titanium: [0.29, 0.31, 0.33],
  holographic: [0.48, 0.57, 0.67],
};

export function pointerLight(x: number, y: number, width: number, height: number): Light {
  return width > 0 && height > 0
    ? { x: clamp((2 * x) / width - 1), y: clamp((2 * y) / height - 1) }
    : initialLight;
}

export function stepLight(light: Light, x: number, y: number): Light {
  return { x: clamp(light.x + x), y: clamp(light.y + y) };
}

export function materialUniforms(width: number, height: number, light: Light, finish: Finish) {
  return new Float32Array([
    Math.max(1, width),
    Math.max(1, height),
    clamp(light.x),
    clamp(light.y),
    ...colors[finish],
    finishes.indexOf(finish),
  ]);
}

export type MaterialRenderer = {
  draw(finish: Finish, light: Light): void;
  dispose(): void;
};
