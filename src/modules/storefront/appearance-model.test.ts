import { expect, it } from "vite-plus/test";
import {
  effectiveAppearance,
  sameAppearance,
  grayscaleAt,
  nextAppearanceBoundary,
  normalAppearance,
  parseAppearance,
} from "./appearance-model";

it("activates precisely at start, restores normal precisely at end", () => {
  const setting = parseAppearance({ mode: "scheduled", startsAt: 1000, endsAt: 2000 })!;
  expect([999, 1000, 1999, 2000].map((now) => grayscaleAt(setting, now))).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect([999, 1000, 2000].map((now) => nextAppearanceBoundary(setting, now))).toEqual([
    1000,
    2000,
    undefined,
  ]);
});
it("manual mode overrides schedules and rejects invalid dates", () => {
  expect(grayscaleAt(normalAppearance, 1500)).toBe(false);
  expect(grayscaleAt(parseAppearance({ mode: "on", startsAt: 1000, endsAt: 2000 })!, 3000)).toBe(
    true,
  );
  expect(parseAppearance({ mode: "scheduled", startsAt: 2000, endsAt: 1000 })).toBeNull();
  expect(parseAppearance({ mode: "scheduled", startsAt: null, endsAt: 1000 })).toBeNull();
});

it("past schedules display off without appearing dirty", () => {
  const scheduled = parseAppearance({ mode: "scheduled", startsAt: 1000, endsAt: 2000 })!;
  expect(effectiveAppearance(scheduled, 1999)).toBe(scheduled);
  expect(effectiveAppearance(scheduled, 2000)).toEqual(normalAppearance);
  expect(sameAppearance(effectiveAppearance(scheduled, 2000), normalAppearance)).toBe(true);
});
