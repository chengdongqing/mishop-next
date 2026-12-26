import { expect, it } from "vite-plus/test";
import { launchState, launchWindowMs, launchTime, assertLaunchOpen } from "./policy";
it("launch time is UTC, starts inclusively, paused blocks indefinitely; normal goods unaffected", () => {
  const startsAt = "2026-12-26 12:00:00.000",
    at = launchTime(startsAt);
  expect(at).toBe(Date.parse("2026-12-26T12:00:00Z"));
  const row = { id: 1, launchStatus: "scheduled" as const, launchStartsAt: startsAt };
  expect(launchState(row, at - 1)).toBe("upcoming");
  expect(() => assertLaunchOpen(row, at - 1)).toThrow("新品尚未开售");
  expect(launchState(row, at)).toBe("rush");
  expect(launchState(row, at + launchWindowMs)).toBe("open");
  expect(launchState({ ...row, launchStatus: "paused" }, at + launchWindowMs)).toBe("paused");
  expect(launchState({ ...row, launchStatus: null, launchStartsAt: null }, at)).toBe("ordinary");
  expect(launchState({ ...row, launchStartsAt: null }, at)).toBe("paused");
});
