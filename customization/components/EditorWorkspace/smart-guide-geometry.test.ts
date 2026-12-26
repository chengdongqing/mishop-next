import { expect, it } from "vite-plus/test";
import { getAlignmentBounds, snapAlignment } from "./smart-guide-geometry";
const rect = { left: 103, top: 97, width: 20, height: 20, angle: 0 };
const targets = [{ left: 0, top: 0, right: 100, bottom: 100 }];
it("both editors snap actual left/top to the canvas edge within 5 screen pixels and release at high zoom", () => {
  const result = snapAlignment(getAlignmentBounds(rect), targets, 1);
  expect(result.delta).toEqual({ x: -3, y: 3 });
  expect(result.guides.map((x) => x.axis)).toEqual(["x", "y"]);
  expect(snapAlignment(getAlignmentBounds(rect), targets, 2).delta).toEqual({ x: 0, y: 0 });
});
it("aligns center as well as edges and never accumulates pointer offset", () => {
  const first = snapAlignment({ left: 41, top: 20, right: 61, bottom: 40 }, targets, 1);
  expect(first.delta.x).toBe(-1);
  const later = snapAlignment({ left: 56, top: 20, right: 76, bottom: 40 }, targets, 1);
  expect(later.delta.x).toBe(0);
});
