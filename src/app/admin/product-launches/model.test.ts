import { expect, it } from "vite-plus/test";
import {
  asIso,
  draftIssue,
  filterLaunches,
  launchCounts,
  launchStatus,
  payload,
  remainingParts,
  toDraft,
  type LaunchRow,
} from "./model";
const now = Date.parse("2026-12-26T12:00:00Z");
const row = (
  id: number,
  name: string,
  status: "scheduled" | "paused",
  time: string,
): LaunchRow => ({
  id,
  name,
  pictureUrl: "/a.png",
  price: "99.00",
  stock: 3,
  enabled: true,
  launchStatus: status,
  launchStartsAt: time,
});
const upcoming = row(11, "Xiaomi 手机", "scheduled", "2026-12-26 13:00:00.000");
const open = row(12, "Watch", "scheduled", "2026-12-26 11:00:00.000");
const paused = row(13, "Tablet", "paused", "2026-12-26 11:00:00.000");
it("distinguishes scheduled, started and paused by real server time and filters by name/id", () => {
  expect(launchStatus(upcoming, now)).toBe("upcoming");
  expect(launchStatus(upcoming, now + 3600000)).toBe("open");
  expect(launchStatus(paused, now + 3600000)).toBe("paused");
  expect(launchCounts([upcoming, open, paused], now)).toEqual({
    all: 3,
    upcoming: 1,
    open: 1,
    paused: 1,
  });
  expect(filterLaunches([upcoming, open, paused], "xiaomi", "all", now)).toEqual([upcoming]);
  expect(filterLaunches([upcoming, open, paused], "#12", "open", now)).toEqual([open]);
  expect(filterLaunches([upcoming, open, paused], "#12", "paused", now)).toEqual([]);
  expect(remainingParts(now + 90061000, now)).toEqual({ days: 1, hours: 1, minutes: 2 });
});
it("retains original optimistic configuration and sends no editable price or stock", () => {
  const draft = toDraft(upcoming);
  expect(draft.startsAt).toBe("2026-12-26T13:00:00.000Z");
  expect(payload(draft)).toEqual({
    productId: 11,
    status: "scheduled",
    startsAt: draft.startsAt,
    expected: { status: "scheduled", startsAt: upcoming.launchStartsAt },
  });
  expect(draftIssue(toDraft(), now)).toBe("productRequired");
  expect(draftIssue({ ...toDraft(), product: upcoming, startsAt: null }, now)).toBe("timeRequired");
  expect(
    draftIssue({ ...toDraft(), product: upcoming, startsAt: asIso(open.launchStartsAt) }, now),
  ).toBe("futureRequired");
  expect(
    draftIssue({ ...toDraft(), product: upcoming, startsAt: asIso(upcoming.launchStartsAt) }, now),
  ).toBeNull();
  expect(draftIssue({ ...draft, product: { ...upcoming, enabled: false } }, now)).toBe(
    "productRequired",
  );
});
