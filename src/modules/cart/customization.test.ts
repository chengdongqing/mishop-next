import { expect, it } from "vite-plus/test";
import type { CartProduct } from "@/types/product";
import type { CustomizationSnapshot } from "@/types/customization";
import { reduceCart, cartLineIdentity, applyGuestChange } from "./state";
import { checkoutInput, matchesCheckout, skuQuantities } from "./rules";
import {
  customizationRequest,
  validCustomization,
  snapshotIdentity,
  buyerCustomization,
} from "./customization";
import { lineSchemaMatches } from "./schema-readiness";
import { cartItems, orderItems } from "@/lib/schema";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";

const snapshot: CustomizationSnapshot = {
  version: 1,
  campaignId: 1,
  podProductId: 2,
  designRevision: "fixture",
  selections: { b: "2", a: "1" },
  display: [{ label: "Name", value: "One" }],
  production: { layers: [{ id: 1, geometry: { x: 2, y: 3 } }] },
};
const original: CartProduct = {
  id: 1,
  productId: 2,
  skuId: 3,
  productName: "Mug",
  skuName: "Blue",
  fullName: "Mug blue",
  pictureUrl: "/test.svg",
  price: "10.00",
  quantity: 1,
  checked: true,
};
const a = { ...original, id: 2, lineKey: "a".repeat(64), customization: snapshot };
const b = {
  ...original,
  id: 3,
  lineKey: "b".repeat(64),
  customization: { ...snapshot, selections: { a: "2" } },
};

it("同 SKU 普通商品和两个定制行独立勾选、数量修改、删除", () => {
  const rows = [original, a, b];
  expect(new Set(rows.map(cartLineIdentity)).size).toBe(3);
  const changed = reduceCart(rows, { type: "quantity", skuId: 3, lineKey: a.lineKey, quantity: 2 });
  expect(changed.map((r) => r.quantity)).toEqual([1, 2, 1]);
  expect(
    reduceCart(changed, { type: "check", skuId: 3, lineKey: b.lineKey, checked: false }).map(
      (r) => r.checked,
    ),
  ).toEqual([true, true, false]);
  expect(
    reduceCart(changed, { type: "remove", skuId: 3, lineKey: a.lineKey }).map((r) => r.id),
  ).toEqual([1, 3]);
  expect(skuQuantities(changed).get(3)).toBe(4);
});
it("结算绑定行键，拒绝恶意未授权快照和客户端价格字段", () => {
  const line = { id: 2, skuId: 3, quantity: 1, price: "10.0", lineKey: a.lineKey };
  expect(matchesCheckout([line], [{ ...line, lineKey: b.lineKey }])).toBe(false);
  expect(matchesCheckout([line], [{ ...line, lineKey: undefined }])).toBe(false);
  expect(checkoutInput.safeParse([{ ...line, lineKey: "bad" }]).success).toBe(false);
  expect(validCustomization(a.lineKey, snapshot)).toBe(true);
  expect(validCustomization("", snapshot)).toBe(false);
  expect(validCustomization(a.lineKey, null)).toBe(false);
  expect(
    customizationRequest.safeParse({
      productId: 2,
      skuId: 3,
      revision: "x",
      selections: { a: "1" },
      quantity: 1,
      price: "0.01",
    }).success,
  ).toBe(false);
});
it("快照比较对 MySQL JSON 对象键顺序稳定，仍保留实际制作不同", () => {
  const reordered = {
    ...snapshot,
    selections: { a: "1", b: "2" },
    display: [{ value: "One", label: "Name" }],
    production: { layers: [{ geometry: { y: 3, x: 2 }, id: 1 }] },
  };
  expect(snapshotIdentity(snapshot)).toBe(snapshotIdentity(reordered));
  expect(snapshotIdentity(snapshot)).not.toBe(
    snapshotIdentity({ ...snapshot, selections: { a: "x" } }),
  );
  expect(buyerCustomization(a).customization).not.toHaveProperty("production");
  expect(a.customization.production).toBeTruthy();
});
it("所有订单和购物车行必须具备完整定制结构，缺列时拒绝", () => {
  expect(lineSchemaMatches([])).toBe(false);
  expect(lineSchemaMatches(["line_key", "customization"])).toBe(true);
  expect(lineSchemaMatches(["line_key"])).toBe(false);
  expect(lineSchemaMatches(["customization"])).toBe(false);
  const db = drizzle.mock({ schema, mode: "default" });
  const cartSQL = db.select().from(cartItems).toSQL().sql;
  const orderSQL = db.select().from(orderItems).toSQL().sql;
  const insertSQL = db
    .insert(cartItems)
    .values({ userId: 1, productId: 2, skuId: 3, quantity: 1 })
    .toSQL().sql;
  const relationalSQL = db.query.orders.findFirst({ with: { items: true } }).toSQL().sql;
  for (const query of [cartSQL, orderSQL, insertSQL, relationalSQL]) {
    expect(query.includes("line_key")).toBe(true);
    expect(query.includes("customization")).toBe(true);
  }
  for (const table of [cartItems, orderItems]) {
    const config = getTableConfig(table);
    expect(config.uniqueConstraints[0].columns.map((c) => c.name)).toEqual([
      table === cartItems ? "user_id" : "order_id",
      "sku_id",
      "line_key",
    ]);
  }
});

it("访客购物车不能把旧规格和新规格静默合并", () => {
  const old = { ...original, attributeRevision: 1 };
  expect(() =>
    applyGuestChange([old], { type: "add", product: { ...old, attributeRevision: 2 } }),
  ).toThrow("规格已变化");
});

it("buyer-facing local marker and fee summary never include frozen production or opaque selection IDs", () => {
  const native = {
    ...snapshot,
    production: {
      kind: "mishop.native-checkout",
      localTest: { v: 1, printStatus: "blocked", reason: "clipart_dimensions" },
      pricing: {
        v: 1,
        currency: "CNY",
        feePerUnit: "2.50",
        fees: [
          {
            kind: "template",
            artworkId: 1,
            templateId: 2,
            label: "Test",
            perUnit: "2.50",
            total: "2.50",
          },
        ],
      },
    },
  };
  const projected = buyerCustomization({ customization: native });
  expect(projected).toMatchObject({
    printTestOnly: true,
    printTestReason: "clipart_dimensions",
    customizationFee: "2.50",
    customization: { selections: {}, display: native.display },
  });
  expect(projected.customization).not.toHaveProperty("production");
  expect(native.selections).not.toEqual({});
});

it("projects only private photo IDs matching the immutable native selection", () => {
  const id = "ab".repeat(16),
    digest = "cd".repeat(32);
  const photo = {
    uploadId: id,
    productId: 2,
    skuId: 3,
    designRevision: digest,
    artworkId: 6,
    templateId: 7,
    layerId: 8,
    originalSha256: "ef".repeat(32),
    printSha256: "12".repeat(32),
    width: 600,
    height: 900,
  };
  const native: CustomizationSnapshot = {
    ...snapshot,
    designRevision: digest,
    selections: { "6:7:8": JSON.stringify({ uploadId: id }) },
    display: [{ label: "Photo", value: "已上传图片" }],
    production: {
      kind: "mishop.native-checkout",
      hostProductId: 2,
      hostSkuId: 3,
      uploads: [photo, photo, { ...photo, uploadId: "aa".repeat(16) }, { ...photo, skuId: 99 }],
    },
  };
  const result = buyerCustomization({ customization: native });
  expect(result.customizationPhotoIds).toEqual([id]);
  expect(result.customization.selections).toEqual({});
  expect(result.customization).not.toHaveProperty("production");
  expect(JSON.stringify(result)).not.toContain(photo.originalSha256);
});
