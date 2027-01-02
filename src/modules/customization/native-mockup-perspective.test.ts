import { expect, it } from "vite-plus/test";
import {
  identityMockupPerspective,
  inverseMockupHomography,
  mockupHomography,
  mockupPerspectiveCss,
  projectMockupPoint,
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
