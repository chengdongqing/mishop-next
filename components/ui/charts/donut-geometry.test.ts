import { expect, it } from "vite-plus/test";
import { donutGeometry } from "./donut-geometry";

it("leaves empty rings empty and uses an undashed full ring for a single nonzero value", () => {
  expect(donutGeometry([0, 0]).segments).toEqual([null, null]);
  expect(donutGeometry([0, 12, 0]).segments).toEqual([null, { kind: "full" }, null]);
});
it("constructs exact radial sector boundaries, including the closing seam", () => {
  const { total, segments } = donutGeometry([3, 58, 1, 3]);
  expect(total).toBe(65);
  const first = segments[0],
    last = segments[3];
  if (first?.kind !== "sector" || last?.kind !== "sector") throw Error("Expected four sectors");
  expect(first.path).toMatch(/^M 97 50 A 47 47 0 0 1 /);
  expect(first.path).toMatch(/ A 33 33 0 0 0 83 50 Z$/);
  expect(last.path).toContain("A 47 47 0 0 1 97 50 L 83 50");
  for (const sector of segments) {
    expect(sector?.kind).toBe("sector");
    if (sector?.kind === "sector") expect(sector.path).not.toMatch(/NaN|Infinity/);
  }
});
it("uses the large arc flag for the dominant segment and skips invalid geometry", () => {
  const { segments } = donutGeometry([3, 58, 1, 3]);
  expect(segments[1]?.kind === "sector" && segments[1].path).toContain("A 47 47 0 1 1");
  expect(donutGeometry([0, NaN, -10, Infinity, 5]).segments).toEqual([
    null,
    null,
    null,
    null,
    { kind: "full" },
  ]);
  const tiny = donutGeometry([1, 999999]);
  expect(tiny.segments.map((s) => s?.kind)).toEqual(["sector", "sector"]);
});
