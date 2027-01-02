import { expect, test } from "vite-plus/test";
import {
  createCrop,
  initialCrop,
  moveCrop,
  resizeCentered,
  resizeCrop,
  resizeCropWithHandle,
  type CropRect,
} from "./geometry";
const size = { width: 1000, height: 600 };
function valid(rect: CropRect, aspect?: number) {
  expect(rect.x).toBeGreaterThanOrEqual(-1e-7);
  expect(rect.y).toBeGreaterThanOrEqual(-1e-7);
  expect(rect.x + rect.width).toBeLessThanOrEqual(size.width + 1e-7);
  expect(rect.y + rect.height).toBeLessThanOrEqual(size.height + 1e-7);
  if (aspect) expect(rect.width / rect.height).toBeCloseTo(aspect, 8);
}
test("centered aspect crop preserves natural pixels and stays in image", () => {
  for (const a of [0.3, 1, 1.5, 4]) {
    const rect = initialCrop(size, a);
    valid(rect, a);
    expect(rect.x + rect.width / 2).toBeCloseTo(size.width / 2);
    expect(rect.y + rect.height / 2).toBeCloseTo(size.height / 2);
  }
});
test("all corners keep the original opposite anchor through bounds and quadrant crossings", () => {
  const rect = { x: 200, y: 100, width: 360, height: 240 };
  for (const handle of ["nw", "ne", "se", "sw"] as const) {
    const ax = handle.includes("w") ? rect.x + rect.width : rect.x;
    const ay = handle.includes("n") ? rect.y + rect.height : rect.y;
    for (const delta of [
      { x: -1000, y: -1000 },
      { x: 1000, y: 1000 },
      { x: 23, y: -16 },
    ]) {
      const result = resizeCropWithHandle(rect, delta, handle, size, 1.5, 20, 20);
      const next = result.rect;
      valid(next, 1.5);
      expect(result.handle.includes("w") ? next.x + next.width : next.x).toBeCloseTo(ax);
      expect(result.handle.includes("n") ? next.y + next.height : next.y).toBeCloseTo(ay);
      expect(next.width).toBeGreaterThanOrEqual(30 - 1e-7);
      expect(next.height).toBeGreaterThanOrEqual(20 - 1e-7);
    }
  }
});

test("cross the fixed anchor and return repeatedly from each corner, with aspect and minima", () => {
  const start = { x: 300, y: 200, width: 160, height: 160 };
  for (const handle of ["nw", "ne", "se", "sw"] as const) {
    const sx = handle.includes("w") ? -1 : 1;
    const sy = handle.includes("n") ? -1 : 1;
    const ax = sx === -1 ? start.x + start.width : start.x;
    const ay = sy === -1 ? start.y + start.height : start.y;
    const opposite = `${sy === -1 ? "s" : "n"}${sx === -1 ? "e" : "w"}`;
    const atAnchor = resizeCropWithHandle(
      start,
      { x: -sx * start.width, y: -sy * start.height },
      handle,
      size,
      1,
      40,
      50,
    );
    expect(atAnchor.handle).toBe(handle);
    expect(atAnchor.rect.width).toBeCloseTo(50);
    expect(atAnchor.rect.height).toBeCloseTo(50);
    for (const distance of [90, 130, 110]) {
      const crossed = resizeCropWithHandle(
        start,
        { x: -sx * (start.width + distance), y: -sy * (start.height + distance) },
        handle,
        size,
        1,
        40,
        50,
      );
      expect(crossed.handle).toBe(opposite);
      expect(crossed.rect.width).toBeCloseTo(distance);
      expect(crossed.rect.height).toBeCloseTo(distance);
      expect(sx === -1 ? crossed.rect.x : crossed.rect.x + crossed.rect.width).toBeCloseTo(ax);
      expect(sy === -1 ? crossed.rect.y : crossed.rect.y + crossed.rect.height).toBeCloseTo(ay);
      valid(crossed.rect, 1);
      const returned = resizeCropWithHandle(
        start,
        { x: sx * (distance - start.width), y: sy * (distance - start.height) },
        handle,
        size,
        1,
        40,
        50,
      );
      expect(returned.handle).toBe(handle);
      expect(returned.rect.width).toBeCloseTo(distance);
      expect(returned.rect.height).toBeCloseTo(distance);
    }
    const crossedX = resizeCropWithHandle(
      start,
      { x: -sx * (start.width + 80), y: sy * (80 - start.height) },
      handle,
      size,
      1,
      40,
      50,
    );
    expect(crossedX.handle).toBe(`${sy === -1 ? "n" : "s"}${sx === -1 ? "e" : "w"}`);
    valid(crossedX.rect, 1);
  }
});

test("free edges and corners can flip independently and keep the other axis", () => {
  const start = { x: 300, y: 200, width: 160, height: 120 };
  for (const [handle, opposite, delta, expected] of [
    ["w", "e", { x: 250, y: 0 }, { x: 460, y: 200, width: 90, height: 120 }],
    ["e", "w", { x: -250, y: 0 }, { x: 210, y: 200, width: 90, height: 120 }],
    ["n", "s", { x: 0, y: 200 }, { x: 300, y: 320, width: 160, height: 80 }],
    ["s", "n", { x: 0, y: -200 }, { x: 300, y: 120, width: 160, height: 80 }],
    ["nw", "se", { x: 250, y: 200 }, { x: 460, y: 320, width: 90, height: 80 }],
  ] as const) {
    const crossed = resizeCropWithHandle(start, delta, handle, size, undefined, 40, 50);
    expect(crossed.handle).toBe(opposite);
    expect(crossed.rect).toEqual(expected);
    expect(resizeCropWithHandle(start, { x: 0, y: 0 }, handle, size, undefined, 40, 50)).toEqual({
      handle,
      rect: start,
    });
    valid(crossed.rect);
  }
});

test("minimum and image boundaries prevent impossible outside-edge flips", () => {
  const tiny = { width: 100, height: 100 };
  const rect = { x: 0, y: 0, width: 100, height: 100 };
  const blocked = resizeCropWithHandle(rect, { x: 200, y: 200 }, "nw", tiny, 1, 40, 50);
  expect(blocked).toEqual({ rect: { x: 50, y: 50, width: 50, height: 50 }, handle: "nw" });
  const edge = resizeCropWithHandle(
    { x: 0, y: 20, width: 85, height: 40 },
    { x: 95, y: 0 },
    "w",
    tiny,
    undefined,
    20,
    30,
  );
  expect(edge).toEqual({ rect: { x: 55, y: 20, width: 30, height: 40 }, handle: "w" });
  const tooSmall = resizeCrop(rect, { x: 99, y: 99 }, "nw", tiny, 1, 200, 200);
  expect(tooSmall).toEqual(rect);
});

test("moving, drawing new selection and centered keyboard scaling remain constrained", () => {
  const crop = initialCrop(size, 1);
  valid(moveCrop(crop, { x: 999, y: 999 }, size), 1);
  for (const point of [
    { x: 50, y: 50 },
    { x: 900, y: 50 },
    { x: 50, y: 500 },
    { x: 900, y: 500 },
  ])
    valid(createCrop({ x: 500, y: 300 }, point, size, 1.5, 10, 10), 1.5);
  const shrunk = resizeCentered(crop, -200, size, 1);
  valid(shrunk, 1);
  expect(shrunk.width).toBeLessThan(crop.width);
  valid(resizeCentered(shrunk, 10000, size, 1), 1);
});
