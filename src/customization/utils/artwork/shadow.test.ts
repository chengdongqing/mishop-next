import { expect, it } from "vite-plus/test";
import { shadowPaint, shadowDistance, localShadowLighting, setShadowFollowLight } from "./shadow";

const light = { angle: 225, power: 64 };
const tools = {
  shadowFollowLight: true,
  shadowDistance: 20,
  shadowBlur: 6,
  shadowColor: "#543210",
};

it("casts away from local light with default projection distance and opacity", () => {
  const manual = {
    shadowLighting: { angle: 0, elevation: 45, power: 80, distance: 5 },
    shadowBlur: 6,
    shadowColor: "#111111",
  };
  const paint = shadowPaint(manual, light, 90, 2);
  expect(paint.dx).toBeCloseTo(0);
  expect(paint.dy).toBeCloseTo(10);
  expect(paint).toMatchObject({ stdDeviation: 12, floodColor: "#111111", floodOpacity: 0.8 });
  expect(shadowDistance({})).toBe(10);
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

it("shortens cast shadows for overhead light", () => {
  const low = shadowPaint(tools, { ...light, elevation: 20 });
  const normal = shadowPaint(tools, light);
  const high = shadowPaint(tools, { ...light, elevation: 75 });
  const overhead = shadowPaint(tools, { ...light, elevation: 90 });
  expect(Math.hypot(low.dx, low.dy)).toBeGreaterThan(Math.hypot(normal.dx, normal.dy));
  expect(Math.hypot(high.dx, high.dy)).toBeLessThan(Math.hypot(normal.dx, normal.dy));
  expect(Math.hypot(overhead.dx, overhead.dy)).toBe(0);
  expect(shadowPaint(tools, { ...light, elevation: 45 })).toEqual(normal);
});

it("uses the same default lighting and bounds for all independent shadows", () => {
  expect(localShadowLighting({})).toEqual({ angle: 225, elevation: 45, power: 72, distance: 10 });
  expect(
    localShadowLighting({
      shadowLighting: { angle: -10, elevation: 100, power: 120, distance: -50 },
    }),
  ).toEqual({ angle: 0, elevation: 90, power: 100, distance: 0 });
  expect(
    localShadowLighting({
      shadowLighting: { angle: 45, elevation: 20, power: 100, distance: 1200 },
    }).distance,
  ).toBe(999);
});
it("shares global light semantics while keeping an independent direction, height, power and distance", () => {
  const local = { angle: 60, elevation: 30, power: 45, distance: 32 };
  const manual = {
    shadowLighting: local,
    shadowFollowLight: false,
    shadowColor: "#886644",
    shadowBlur: 4,
  };
  for (const rotation of [0, 30, 90]) {
    expect(shadowPaint(manual, light, rotation, 2)).toEqual(
      shadowPaint(
        {
          ...manual,
          shadowDistance: local.distance,
          shadowFollowLight: true,
        },
        local,
        rotation,
        2,
      ),
    );
    expect(shadowPaint(manual, { angle: 330, power: 90, elevation: 80 }, rotation, 2)).toEqual(
      shadowPaint(manual, light, rotation, 2),
    );
  }
  expect(
    Math.abs(shadowPaint({ ...manual, shadowLighting: { ...local, elevation: 90 } }, light).dx),
  ).toBe(0);
  expect(shadowPaint({ ...manual, shadowLighting: { ...local, power: 0 } }, light)).toMatchObject({
    floodOpacity: 0,
  });
});

it("snapshots first detachment and preserves local settings through global follow", () => {
  const global = { angle: 220, elevation: 25, power: 68 };
  const source = {
    shadowFollowLight: true,
    shadowDistance: 23,
    shadowColor: "#112233",
    shadowBlur: 3,
  } as Parameters<typeof setShadowFollowLight>[0];
  const original = shadowPaint(source, global, -25, 2);
  setShadowFollowLight(source, false, global);
  expect(shadowPaint(source, global, -25, 2)).toEqual(original);
  expect(source.shadowLighting).toEqual({ ...global, distance: 23 });
  source.shadowLighting = { angle: 15, elevation: 75, power: 12, distance: 41 };
  const independent = shadowPaint(source, global, -25);
  setShadowFollowLight(source, true, global);
  expect(shadowPaint(source, global, -25)).not.toEqual(independent);
  setShadowFollowLight(source, false, { angle: 80, power: 99, elevation: 20 });
  expect(shadowPaint(source, global, -25)).toEqual(independent);
  expect(source).toMatchObject({
    shadowDistance: 23,
    shadowColor: "#112233",
    shadowBlur: 3,
  });
});

it("retains a previously independent light after following and detaching", () => {
  const source = {
    shadowFollowLight: false,
    shadowLighting: { angle: 120, elevation: 60, power: 88, distance: 9 },
    shadowBlur: 5,
  } as Parameters<typeof setShadowFollowLight>[0];
  const original = shadowPaint(source, undefined, 40);
  setShadowFollowLight(source, true, light);
  setShadowFollowLight(source, false, light);
  expect(shadowPaint(source, light, 40)).toEqual(original);
});
