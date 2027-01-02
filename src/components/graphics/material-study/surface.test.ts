import { expect, it } from "vite-plus/test";
import { initialLight, materialUniforms, pointerLight, stepLight } from "./surface";

it("maps mouse and keyboard lighting to a bounded coordinate space", () => {
  expect(pointerLight(50, 100, 100, 200)).toEqual({ x: 0, y: 0 });
  expect(pointerLight(-100, 500, 100, 200)).toEqual({ x: -1, y: 1 });
  expect(pointerLight(5, 5, 0, 0)).toEqual(initialLight);
  expect(stepLight({ x: 0.9, y: -0.9 }, 0.3, -0.3)).toEqual({ x: 1, y: -1 });
});

it("keeps the GPU uniform layout aligned and changes finishes without assets", () => {
  const a = materialUniforms(800, 600, initialLight, "brushed");
  const b = materialUniforms(800, 600, initialLight, "holographic");
  expect(a.byteLength).toBe(32);
  expect(a[7]).toBe(0);
  expect(b[7]).toBe(2);
  expect(a.slice(4, 7)).not.toEqual(b.slice(4, 7));
});
