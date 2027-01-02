import { expect, it } from "vite-plus/test";
import { wrapU, wrapUniforms } from "./surface";
it("maps the cylinder's visible hemisphere with nonlinear angle and a seamless rotation", () => {
  expect(wrapU(0, 0, 1)).toBeCloseTo(0.5);
  expect(wrapU(-1, 0, 1)).toBeCloseTo(0.25);
  expect(wrapU(1, 0, 1)).toBeCloseTo(0.75);
  expect(wrapU(0.5, 0, 1)).toBeCloseTo(0.5 + 1 / 12);
  expect(wrapU(0.5, 0, 0)).toBeCloseTo(0.625);
  expect(wrapU(0.7, 360, 1)).toBeCloseTo(wrapU(0.7, 0, 1));
  expect(wrapUniforms(100, 100, { rotation: 180, curvature: 2 }).byteLength).toBe(16);
});
