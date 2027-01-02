import { expect, it } from "vite-plus/test";
import { camera, handset, outline, pose, scrollPosition } from "./scene";

it("pins to the measured header and clamps both ends", () => {
  expect(scrollPosition(130, 100, 600)).toBe(0);
  expect(scrollPosition(-200, 100, 600)).toBe(0.5);
  expect(scrollPosition(-520, 100, 600)).toBe(1);
  expect(scrollPosition(-520, 100, 0)).toBe(0);
});
it("reassembles without crossing layers and rewinds to the same poses", () => {
  const track = Array.from({ length: 201 }, (_, i) => pose(i / 200));
  expect(track[0].lifts.every((n) => n === 0)).toBe(true);
  expect(track[200].lifts.every((n) => n === 0)).toBe(true);
  expect(new Set(track.map((p) => p.stage)).size).toBe(7);
  for (let i = 200; i >= 0; i--) {
    const view = pose(i / 200);
    expect(view).toEqual(track[i]);
    for (let j = 1; j < 5; j++) expect(view.lifts[j]).toBeGreaterThanOrEqual(view.lifts[j - 1]);
  }
});
it("keeps projected geometry within the frame from portrait to landscape", () => {
  const parts = handset();
  expect(new Set(parts.map((p) => p.layer)).size).toBe(5);
  const edges = parts.flatMap((p) =>
    outline(p, 2).map(([x, y]) => [x, y, p.z + p.thickness, p.layer]),
  );
  let extent = 0;
  for (const [width, height] of [
    [360, 520],
    [960, 720],
    [850, 290],
  ]) {
    for (let i = 0; i <= 60; i++) {
      const view = pose(i / 60);
      const [c, s, a, b, sx, sy] = camera(view, width, height);
      for (const [x, y, z, l] of edges) {
        const across = x * s + y * c,
          up = z - 0.34 + view.lifts[l];
        const w = 1 - (across * b + up * a) / 16;
        extent = Math.max(
          extent,
          Math.abs(((x * c - y * s) * 2 * sx) / w),
          Math.abs(((across * a - up * b) * 2 * sy) / w),
        );
      }
    }
  }
  expect(extent).toBeLessThan(1);
});
