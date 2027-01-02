import { expect, it } from "vite-plus/test";
import {
  defaultMaterial,
  defaultSurface,
  dielectricF0,
  fresnelSchlick,
  materialPresets,
  normalizeSurface,
  shadePbr,
  surfaceAlpha,
  surfacePattern,
} from "./index.js";
it("normalizes physical parameters and keeps independently editable presets", () => {
  expect(
    normalizeSurface({ ior: 9, opacity: -10, transmission: 110, pattern: "wood" }),
  ).toMatchObject({ ior: 3, opacity: 0, transmission: 100, pattern: "wood" });
  expect(materialPresets).toHaveLength(9);
  expect(new Set(materialPresets.map((p) => JSON.stringify(p.parameters))).size).toBe(9);
  expect(defaultMaterial().surface.maps).toEqual({});
});
it("implements the dielectric Fresnel curve, distinct roughness and transmission", () => {
  expect(dielectricF0(1.5)).toBeCloseTo(0.04);
  expect(fresnelSchlick(0, 0.04)).toBe(1);
  expect(fresnelSchlick(1, 0.04)).toBeCloseTo(0.04);
  const normal = [0, 0, 1] as const,
    base = [0.45, 0.58, 0.72] as const,
    light = [0.2, 0.4, 0.89] as const;
  expect(shadePbr(base, normal, light, normal, 1, 0.1, defaultSurface(), 1)).not.toEqual(
    shadePbr(base, normal, light, normal, 0, 0.8, defaultSurface(), 1),
  );
  expect(surfaceAlpha({ ...defaultSurface(), opacity: 70, transmission: 80 })).toBeLessThan(0.3);
  expect(surfacePattern("stone", 0.1, 0.6, 100, 0)).not.toBe(
    surfacePattern("stone", 0.2, 0.6, 100, 0),
  );
});
