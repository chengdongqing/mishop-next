import { expect, it } from "vite-plus/test";
import {
  reportSelection,
  isDateKey,
  resolveOverviewSelection,
  overviewWindow,
  rangeBuckets,
  validOverviewRange,
  overviewHref,
} from "./overview-contract";
import { formatExactCny } from "@/i18n/admin/quantity";
it("calendar validates leap year, date inputs and inclusive end dates", () => {
  expect(isDateKey("2024-02-29")).toBe(true);
  expect(isDateKey("2023-02-29")).toBe(false);
  const today = "2026-12-28";
  expect(resolveOverviewSelection("month", "2024-02-29", today)).toEqual({
    period: "month",
    date: "2024-02-01",
  });
  expect(overviewWindow(resolveOverviewSelection("month", "2024-02-29", today))).toEqual({
    start: "2024-02-01",
    end: "2024-03-01",
  });
  expect(overviewWindow(resolveOverviewSelection("year", "2024-02-29", today))).toEqual({
    start: "2024-01-01",
    end: "2025-01-01",
  });
  expect(resolveOverviewSelection("day", "2029-01-01", today).date).toBe(today);
  const range = resolveOverviewSelection("range", "2024-02-28", today, "2024-03-01");
  expect(overviewWindow(range).end).toBe("2024-03-02");
  expect(rangeBuckets(range, today).keys).toEqual(["2024-02-28", "2024-02-29", "2024-03-01"]);
  expect(overviewHref("users", range)).toContain("to=2024-03-01");
  expect(validOverviewRange("2024-03-02", "2024-03-01", today)).toBe(false);
  expect(validOverviewRange("2010-01-01", today, today)).toBe(false);
  expect(
    rangeBuckets(resolveOverviewSelection("range", "2024-01-01", today, "2024-12-31"), today).keys,
  ).toHaveLength(12);
});
it("money retains currency unit and exact cents even beyond safe integer", () => {
  expect(formatExactCny("zh-CN", "999999999999999999.99").replace(/[^0-9.]/g, "")).toBe(
    "999999999999999999.99",
  );
  expect(formatExactCny("en", "123.45")).toMatch(/[^0-9.]123\.45/);
});

it("uses hours for single-day custom reports without rewriting their links", () => {
  const selection = resolveOverviewSelection("range", "2026-12-01", "2026-12-30", "2026-12-01");
  expect(reportSelection(selection)).toEqual({ period: "day", date: "2026-12-01" });
  expect(overviewHref("products", selection)).toContain("period=range");
});
