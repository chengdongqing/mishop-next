import { expect, it } from "vite-plus/test";
import type { FlashOffer } from "@/modules/flash-sale/read";
import { nextFlashBoundary, selectedFlashSession, visibleFlashSessions } from "./flash-sessions";

const offer = (
  sessionId: number,
  startsAt: number,
  endsAt: number,
  id = sessionId,
): FlashOffer => ({
  sessionId,
  startsAt,
  endsAt,
  id,
  title: "Event " + sessionId,
  skuId: id,
  productId: id,
  name: "Product " + id,
  skuName: "Variant",
  description: null,
  pictureUrl: "/a",
  price: "5",
  ordinaryPrice: "10",
  remaining: 5,
  perUserLimit: 1,
  attributeRevision: 1,
  serverNow: 10,
});
it("keeps all simultaneous active events with separate product groups and stable selection", () => {
  const first = offer(1, 0, 20),
    a2 = offer(1, 0, 20, 101),
    second = offer(2, 5, 30);
  const all = [first, a2, second, offer(3, 40, 60)];
  const groups = visibleFlashSessions(all, 10);
  expect(groups.map((g) => g.map((x) => x.id))).toEqual([[1, 101], [2]]);
  expect(selectedFlashSession(groups, 2)).toEqual([second]);
  expect(nextFlashBoundary(all, 10)).toBe(20);
  expect(selectedFlashSession(visibleFlashSessions(all, 20), 1)).toEqual([second]);
});
it("after all active events expire, retains just the earliest upcoming event; then hides when none exist", () => {
  const all = [offer(1, 0, 10), offer(2, 30, 60), offer(3, 35, 70)];
  expect(visibleFlashSessions(all, 10).map((g) => g[0].sessionId)).toEqual([2]);
  expect(visibleFlashSessions(all, 35).map((g) => g[0].sessionId)).toEqual([2, 3]);
  expect(visibleFlashSessions(all, 70)).toEqual([]);
  expect(selectedFlashSession([], 2)).toEqual([]);
  expect(nextFlashBoundary(all, 70)).toBeUndefined();
});
