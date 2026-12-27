import { describe, expect, it } from "vite-plus/test";
import {
  flashBuyHref,
  parseFlashBuyQuery,
  selectProductFlashOffer,
  flashAvailability,
} from "./inline-purchase";
import type { FlashOffer } from "./read";
const base: FlashOffer = {
  id: 9,
  sessionId: 1,
  title: "event",
  skuId: 3,
  productId: 2,
  name: "phone",
  skuName: "blue",
  description: null,
  pictureUrl: "/x",
  price: "49.00",
  ordinaryPrice: "100.00",
  remaining: 8,
  perUserLimit: 2,
  attributeRevision: 4,
  startsAt: 1000,
  endsAt: 4000,
  serverNow: 2000,
};
describe("flash purchase links and live offer state", () => {
  it("builds SKU-only links and ignores obsolete activity hints", () => {
    expect(flashBuyHref(2, 3)).toBe("/products/2/buy?sku=3");
    expect(parseFlashBuyQuery(new URLSearchParams("sku=3&flash=9"))).toEqual({ skuId: 3 });
    expect(parseFlashBuyQuery(new URLSearchParams("sku=3&flash=abc&flash=0"))).toEqual({
      skuId: 3,
    });
    for (const query of ["sku=3&sku=4", "sku=-1", "sku=9007199254740992", "sku=03"])
      expect(parseFlashBuyQuery(new URLSearchParams(query)).skuId).toBeUndefined();
  });
  it("selects only actual product and SKU from current offers", () => {
    const wrongProduct = { ...base, productId: 10 },
      wrongSku = { ...base, skuId: 8 },
      another = { ...base, id: 11 };
    expect(selectProductFlashOffer([wrongProduct, wrongSku, base, another], 2, 3)?.id).toBe(9);
    expect(selectProductFlashOffer([base], 2, 8)).toBeUndefined();
    expect(selectProductFlashOffer([wrongProduct, another], 2, 3)?.id).toBe(11);
  });
  it("never exposes an expired snapshot, but may select a later session for the same SKU", () => {
    const upcoming = { ...base, id: 12, startsAt: 5000, endsAt: 8000 };
    expect(selectProductFlashOffer([base], 2, 3, 20000, 22000)).toBeUndefined();
    expect(selectProductFlashOffer([base, upcoming], 2, 3, 20000, 22000)?.id).toBe(12);
    expect(selectProductFlashOffer([{ ...base, serverNow: base.endsAt }], 2, 3)).toBeUndefined();
  });
  it("uses authoritative server-time offset, revision and capacity boundaries", () => {
    expect(flashAvailability(base, 20000, 4, 20000)).toBe("active");
    expect(flashAvailability({ ...base, startsAt: 2500 }, 20000, 4, 20000)).toBe("upcoming");
    expect(flashAvailability(base, 20000, 4, 22000)).toBe("ended");
    expect(flashAvailability({ ...base, remaining: 0 }, 20000, 4, 20000)).toBe("soldOut");
    expect(flashAvailability(base, 20000, 5, 20000)).toBe("revision");
  });
});
