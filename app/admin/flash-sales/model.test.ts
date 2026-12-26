import { expect, it } from "vite-plus/test";
import {
  addVariants,
  eligibilityForEvent,
  removeVariant,
  draftError,
  eventStatus,
  eventTotals,
  toDraft,
  type FlashDraft,
} from "./model";
import type { FlashCatalogSku } from "@/modules/flash-sale/admin-catalog";
import type { AdminFlashSession } from "@/modules/flash-sale/admin";
const now = Date.now(),
  fixture = {
    id: 1,
    title: "Fixture",
    startsAt: new Date(now - 1000).toISOString(),
    endsAt: new Date(now + 360000).toISOString(),
    enabled: true,
    items: [{ id: 2, skuId: 11, price: "49.00", capacity: 8, reserved: 3, perUserLimit: 1 }],
  } satisfies AdminFlashSession;
const sku = (skuId: number, overrides: Partial<FlashCatalogSku> = {}): FlashCatalogSku => ({
  skuId,
  productId: 1,
  name: "Product",
  skuName: `Variant ${skuId}`,
  pictureUrl: "/logo.png",
  price: "100.00",
  stocks: 2,
  eligibility: "eligible",
  launchStatus: null,
  launchStartsAt: null,
  ...overrides,
});
it("multi-select deduplicates existing variants, disallows ineligible ones, and only removes newly added variants", () => {
  const draft = addVariants(toDraft(fixture), [
    sku(11),
    sku(12),
    sku(12),
    sku(13, { eligibility: "customized" }),
  ]);
  expect(draft.items.map((i) => i.skuId)).toEqual([11, 12]);
  expect(draft.items[1]).toMatchObject({ price: "", capacity: 1, existing: false });
  expect(removeVariant(draft, 11).items).toHaveLength(2);
  expect(removeVariant(draft, 12).items.map((i) => i.skuId)).toEqual([11]);
  const max = {
    ...draft,
    items: Array.from({ length: 99 }, (_, i) => ({ ...draft.items[1], skuId: 100 + i })),
  };
  expect(addVariants(max, [sku(201), sku(202)]).items).toHaveLength(100);
});
it("checks actual regular price, quota and user limit, protects saved ineligible rows, and differentiates schedule status", () => {
  const option = sku(11),
    opts = new Map([[11, option]]);
  expect(draftError(toDraft(fixture), opts).invalid).toBe(false);
  const broken = {
    ...toDraft(fixture),
    items: [{ ...toDraft(fixture).items[0], price: "100.00", capacity: 2, perUserLimit: 101 }],
  };
  expect(draftError(broken, opts).rows.get(11)).toMatchObject({
    price: "belowRegular",
    capacity: "quotaValidation",
    limit: "limitValidation",
  });
  expect(
    draftError(toDraft(fixture), new Map([[11, sku(11, { eligibility: "unpublished" })]])).rows.get(
      11,
    )?.eligible,
  ).toBe("cannotEnable");
  expect(draftError({ ...toDraft(fixture), enabled: false }, new Map()).invalid).toBe(false);
  expect(eventTotals(fixture, opts)).toEqual({
    capacity: 8,
    reserved: 3,
    remaining: 5,
    available: 2,
  });
  expect(eventStatus(fixture, now)).toBe("active");
  expect(eventStatus(fixture, now + 400000)).toBe("ended");
  expect(eventStatus(fixture, now - 2000)).toBe("upcoming");
  expect(eventStatus({ ...fixture, enabled: false }, now)).toBe("disabled");
});

it("scheduled launch allows a later event but paused or later-than-event products are ineligible", () => {
  expect(eligibilityForEvent(sku(11, { launchStatus: "paused" }), fixture.startsAt)).toBe(
    "launchPaused",
  );
  expect(
    eligibilityForEvent(
      sku(11, { launchStatus: "scheduled", launchStartsAt: new Date(now + 100000).toISOString() }),
      fixture.startsAt,
    ),
  ).toBe("launchFuture");
  expect(
    eligibilityForEvent(
      sku(11, { launchStatus: "scheduled", launchStartsAt: new Date(now - 100000).toISOString() }),
      fixture.startsAt,
    ),
  ).toBe("eligible");
});
