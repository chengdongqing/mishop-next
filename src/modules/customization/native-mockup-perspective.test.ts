import { expect, it } from "vite-plus/test";
import {
  identityMockupPerspective,
  inverseMockupHomography,
  mockupHomography,
  mockupPerspectiveCss,
  projectMockupPoint,
  projectCylinderX,
  projectSurfaceLocal,
  inverseSurfaceLocal,
  mockupProjectedBoundary,
  inverseCylinderX,
  layerToScene,
  sceneToLayer,
} from "render-lattice/core";
import {
  mockupRasterFit,
  mockupRasterDimensions,
  mockupPreviewScale,
  mockupPreviewDisplayWidth,
} from "./native-mockup-raster";
const corners = {
  tl: { x: 10, y: 15 },
  tr: { x: 140, y: 0 },
  bl: { x: -10, y: 110 },
  br: { x: 120, y: 80 },
};
it("maps four exact original corners and inverts interior projective points", () => {
  const w = 120,
    h = 90,
    m = mockupHomography(w, h, corners),
    inv = inverseMockupHomography(m);
  for (const [src, dst] of [
    [{ x: 0, y: 0 }, corners.tl],
    [{ x: w, y: 0 }, corners.tr],
    [{ x: 0, y: h }, corners.bl],
    [{ x: w, y: h }, corners.br],
  ]) {
    const actual = projectMockupPoint(m, src);
    expect(actual.x).toBeCloseTo(dst.x, 10);
    expect(actual.y).toBeCloseTo(dst.y, 10);
  }
  for (let x = 0; x <= w; x += 10)
    for (let y = 0; y <= h; y += 10) {
      const actual = projectMockupPoint(inv, projectMockupPoint(m, { x, y }));
      expect(actual.x).toBeCloseTo(x, 10);
      expect(actual.y).toBeCloseTo(y, 10);
    }
  const matrix = mockupPerspectiveCss(w, h, corners).slice(9, -1).split(",").map(Number);
  const p = { x: 37, y: 52 };
  const d = matrix[3] * p.x + matrix[7] * p.y + matrix[15];
  const expected = projectMockupPoint(m, p);
  expect((matrix[0] * p.x + matrix[4] * p.y + matrix[12]) / d).toBeCloseTo(expected.x, 10);
  expect((matrix[1] * p.x + matrix[5] * p.y + matrix[13]) / d).toBeCloseTo(expected.y, 10);
});
it("identity, rejected bow-tie/degenerate and aspect fit", () => {
  expect(mockupHomography(100, 80, identityMockupPerspective(100, 80))).toEqual([
    1, 0, 0, 0, 1, 0, -0, -0, 1,
  ]);
  expect(() => mockupHomography(100, 80, { ...corners, tr: corners.bl, bl: corners.tr })).toThrow();
  expect(() => mockupHomography(100, 80, { ...corners, tr: corners.tl })).toThrow();
  expect(mockupRasterFit(400, 200, 300, 300)).toEqual({
    left: 0,
    top: 75,
    width: 300,
    height: 150,
  });
  expect(mockupRasterFit(400, 200, 300, 300, true)).toEqual({
    left: 0,
    top: 0,
    width: 300,
    height: 300,
  });
});

it("calculates preview resolution from the device and source artwork without hardcoding a size", () => {
  const layer = { type: "print", artworkId: 928, width: 748, height: 520, opacity: 1 };
  const artwork = new Map([[928, { width: 1440, height: 1000 }]]);
  const wallet = {
    width: 800,
    height: 800,
    layers: [layer],
  } as unknown as import("./native-mockup").NativeMockupComposition;
  expect(mockupPreviewDisplayWidth(1440)).toBe(712);
  expect(mockupPreviewDisplayWidth(360)).toBe(280);
  const side = 800 * mockupPreviewScale(wallet, mockupPreviewDisplayWidth(1440), 2, artwork);
  expect(side).toBeCloseTo(1540.1, 0);
  const other = { ...wallet, width: 1200, height: 600, layers: [] };
  expect(mockupPreviewScale(other, 500, 2, new Map())).toBe(1);
  expect(mockupRasterDimensions(800, 500, undefined, 1424)).toEqual({ width: 1424, height: 890 });
  expect(mockupRasterDimensions(2200, 1100, 1024)).toEqual({ width: 1024, height: 512 });
  expect(mockupRasterDimensions(800, 800, 1024)).toEqual({ width: 800, height: 800 });
});

it("cylindrical projection compresses edges, preserves endpoints and inverts exactly", () => {
  for (const curve of [0, 25, 70, 100]) {
    expect(projectCylinderX(0, curve)).toBeCloseTo(0, 10);
    expect(projectCylinderX(0.5, curve)).toBeCloseTo(0.5, 10);
    expect(projectCylinderX(1, curve)).toBeCloseTo(1, 10);
    for (let i = -20; i <= 120; i++) {
      const x = i / 100;
      expect(inverseCylinderX(projectCylinderX(x, curve), curve)).toBeCloseTo(x, 8);
    }
  }
  expect(projectCylinderX(0.25, 100)).toBeLessThan(0.25);
  expect(projectCylinderX(0.75, 100)).toBeGreaterThan(0.75);
  expect(() => projectCylinderX(0.2, 101)).toThrow();
  const layer = {
    id: "curve",
    type: "shape",
    x: 20,
    y: 30,
    width: 120,
    height: 90,
    rotation: 18,
    perspective: { ...corners, curvature: 85 },
  } as Parameters<typeof layerToScene>[1];
  for (const p of [
    { x: 20, y: 22 },
    { x: 90, y: 70 },
    { x: 110, y: 20 },
  ]) {
    const actual = sceneToLayer(layerToScene(p, layer), layer);
    expect(actual.x).toBeCloseTo(p.x, 8);
    expect(actual.y).toBeCloseTo(p.y, 8);
  }
});

it("bows both edges independently, preserves corners and inverts the combined geometry", () => {
  const p = { ...identityMockupPerspective(120, 90), curvature: 90, bendTop: 20, bendBottom: -10 };
  expect(projectSurfaceLocal({ x: 60, y: 0 }, 120, 90, p)).toEqual({ x: 60, y: 18 });
  expect(projectSurfaceLocal({ x: 60, y: 90 }, 120, 90, p)).toEqual({ x: 60, y: 81 });
  expect(projectSurfaceLocal({ x: 0, y: 0 }, 120, 90, p)).toEqual({ x: 0, y: 0 });
  for (const x of [0, 1, 30, 60, 90, 120])
    for (const y of [0, 20, 45, 90]) {
      const actual = inverseSurfaceLocal(projectSurfaceLocal({ x, y }, 120, 90, p), 120, 90, p);
      expect(actual.x).toBeCloseTo(x, 8);
      expect(actual.y).toBeCloseTo(y, 8);
    }
  const boundary = mockupProjectedBoundary(120, 90, { ...p, bendTop: -40, bendBottom: 40 });
  expect(Math.min(...boundary.map((v) => v.y))).toBeCloseTo(-36);
  expect(Math.max(...boundary.map((v) => v.y))).toBeCloseTo(126);
});
