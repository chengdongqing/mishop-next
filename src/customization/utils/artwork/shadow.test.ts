import { expect, it } from "vite-plus/test";
import { shadowPaint, shadowDistance } from "./shadow";

const light = { angle: 225, power: 64 };
const tools = {
  shadowFollowLight: true,
  shadowDistance: 20,
  shadowBlur: 6,
  shadowColor: "#543210",
};

it("casts away from the light and keeps manual offsets intact when detached", () => {
  const manual = { shadowX: -3, shadowY: 4, shadowBlur: 6, shadowColor: "#111111" };
  expect(shadowDistance(manual)).toBe(5);
  expect(shadowPaint(manual, light, 90, 2)).toEqual({
    dx: -6,
    dy: 8,
    stdDeviation: 12,
    floodColor: "#111111",
  });
  expect(shadowPaint({ ...manual, shadowFollowLight: true }, { angle: 0, power: 0 })).toMatchObject(
    { dx: -5, floodOpacity: 0 },
  );
  expect(shadowPaint({ ...manual, shadowFollowLight: false }, light)).toEqual(
    shadowPaint(manual, undefined),
  );
});
it("keeps image, rotated text and scaled calendar shadows aligned in canvas space", () => {
  const image = shadowPaint(tools, light, 0, 0.5);
  const text = shadowPaint(tools, light, 90, 0.5);
  const calendar = shadowPaint(tools, light, 90);
  expect(image.dx).toBeCloseTo(Math.sqrt(50));
  expect(image.dy).toBeCloseTo(Math.sqrt(50));
  expect(image).toMatchObject({ floodOpacity: 0.64 });
  expect(-text.dy).toBeCloseTo(image.dx);
  expect(text.dx).toBeCloseTo(image.dy);
  expect(calendar.dx * 0.5).toBeCloseTo(text.dx);
  expect(calendar.stdDeviation * 0.5).toBe(text.stdDeviation);
  expect(shadowDistance({ ...tools, shadowDistance: 0 })).toBe(0);
});
