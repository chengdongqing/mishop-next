import { expect, it } from "vite-plus/test";
import { mockupSampleCrop, validMockupSample, normalizedMockupSample } from "./mockup-sample";
it("samples either half in source coordinates without modifying the original size", () => {
  const size = { width: 2717, height: 1146 };
  expect(mockupSampleCrop(undefined, size)).toBeUndefined();
  expect(mockupSampleCrop("left", size)).toEqual({ left: 0, top: 0, width: 1358.5, height: 1146 });
  expect(mockupSampleCrop("right", size)).toEqual({
    left: 1358.5,
    top: 0,
    width: 1358.5,
    height: 1146,
  });
  expect(size).toEqual({ width: 2717, height: 1146 });
});

it("supports arbitrary normalized crop, clamps rounding and rejects out of bounds values", () => {
  const size = { width: 2000, height: 1000 },
    sample = { left: 0.2, top: 0.1, width: 0.35, height: 0.6 };
  expect(validMockupSample(sample)).toBe(true);
  expect(mockupSampleCrop(sample, size)).toEqual({ left: 400, top: 100, width: 700, height: 600 });
  expect(normalizedMockupSample({ left: 400, top: 100, width: 700, height: 600 }, size)).toEqual(
    sample,
  );
  expect(validMockupSample({ ...sample, left: 0.9 })).toBe(false);
});
