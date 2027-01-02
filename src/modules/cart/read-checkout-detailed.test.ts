import { expect, it, vi } from "vite-plus/test";
import type { Database } from "@/infrastructure/database";
import type { CartProduct } from "@/types/product";
import { readCart, readCheckoutDetailed, readCheckout } from "./read";
import { quoteCartProducts } from "../flash-sale/cart-quote";
vi.mock("./schema-readiness", () => ({ assertLineSchema: vi.fn(async () => {}) }));
vi.mock("../flash-sale/cart-quote", () => ({
  quoteCartProducts: vi.fn(
    async (_db: Database, _user: number, products: CartProduct[]) => products,
  ),
}));
const row = (id: number, quantity: number, skuId = 3) => ({
  id,
  originalSkuId: skuId,
  quantity,
  checked: true,
  lineKey: "",
  customization: null,
  attributeRevision: 1,
  flashItemId: null,
  flashUnitPrice: null,
  product: { id: 2, name: "Synthetic cup", slug: null, enabled: true, launchBlocked: 0 },
  sku: {
    id: skuId,
    productId: 2,
    name: "Blue",
    pictureUrl: "/fixture.png",
    price: "10.00",
    limits: 3,
    stocks: 5,
    attributeRevision: 1,
  },
});
function model(items: unknown[]) {
  const query = { leftJoin: vi.fn(), where: vi.fn(async () => [...items]) };
  query.leftJoin.mockReturnValue(query);
  return { select: vi.fn(() => ({ from: vi.fn(() => query) })) } as unknown as Database;
}
it("names both selected rows when shared SKU exceeds cumulative limits and does not quote or mutate them", async () => {
  const items = [row(1, 2), row(2, 2)],
    db = model(items);
  const result = await readCheckoutDetailed(db, 7);
  expect(result).toEqual({
    ok: false,
    issues: [2, 1].map((lineId) => ({
      lineId,
      productName: "Synthetic cup",
      skuName: "Blue",
      skuId: 3,
      reason: "商品加入购物车数量超过限购数",
    })),
  });
  expect(quoteCartProducts).not.toHaveBeenCalled();
  expect(items.every((item) => item.checked)).toBe(true);
});
it("retains unavailable/missing selected rows with exact safe labels instead of a partial checkout", async () => {
  const missing = { ...row(2, 1, 9), sku: null },
    stale = row(3, 1, 8);
  stale.sku.attributeRevision = 2;
  const result = await readCheckoutDetailed(model([row(1, 1), missing, stale]), 7);
  expect(result).toEqual({
    ok: false,
    issues: [
      {
        lineId: 3,
        productName: "Synthetic cup",
        skuName: "Blue",
        skuId: 8,
        reason: "商品规格已变化，请删除后重新选择",
      },
      {
        lineId: 2,
        productName: "Synthetic cup",
        skuName: undefined,
        skuId: 9,
        reason: "商品不存在",
      },
    ],
  });
});
it("preserves normal checkout summary and legacy null result contract on failure", async () => {
  const result = await readCheckoutDetailed(model([row(1, 2)]), 7);
  expect(result).toMatchObject({ ok: true, data: { summary: { payableAmount: "20" } } });
  expect(await readCheckout(model([]), 7)).toBeNull();
});

it("uses the same newest-first order in the cart and checkout, including ID tie-breaks", async () => {
  const rows = [
    { ...row(3, 1, 9), createdAt: new Date("2026-01-01") },
    { ...row(1, 1, 8), createdAt: new Date("2026-01-02") },
    { ...row(2, 1, 7), createdAt: new Date("2026-01-02") },
  ];
  const result = await readCheckoutDetailed(model(rows), 7);
  expect(result.ok && result.data.products.map((p) => p.id)).toEqual([2, 1, 3]);
  expect((await readCart(model(rows), 7)).map((p) => p.id)).toEqual([2, 1, 3]);
});
