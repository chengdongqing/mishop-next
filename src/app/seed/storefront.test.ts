import { expect, it } from "vite-plus/test";
import { getTableName } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import { seedStorefrontContent } from "./storefront";
import {
  productCategoriesData,
  productLabelsData,
  productsData,
  productSkusData,
} from "@/lib/placeholder-data";

function recorder() {
  const records = new Map<string, Record<string, unknown>[]>();
  const tx = {
    insert(table: Parameters<typeof getTableName>[0]) {
      return {
        async values(value: Record<string, unknown> | Record<string, unknown>[]) {
          const name = getTableName(table);
          records.set(name, [
            ...(records.get(name) ?? []),
            ...(Array.isArray(value) ? value : [value]),
          ]);
        },
      };
    },
  };
  return { tx: tx as unknown as Transaction, records };
}

const localizable = {
  product_categories: ["name"],
  product_labels: ["name"],
  layout_header_navs: ["name"],
  products: ["name", "description"],
  product_skus: ["name"],
  layout_hero_categories: ["name"],
  layout_bricks: ["name"],
  layout_brick_tabs: ["name"],
  videos: ["title", "description"],
  layout_quick_links: ["title"],
};
function assertTranslations(records: Map<string, Record<string, unknown>[]>) {
  for (const [table, fields] of Object.entries(localizable)) {
    for (const row of records.get(table) ?? []) {
      const translations = row.translations as Record<string, Record<string, string>>;
      expect(Object.keys(translations).sort()).toEqual(["ar", "en", "zh-TW"]);
      for (const field of fields) {
        if (!row[field]) continue;
        for (const locale of ["zh-TW", "en", "ar"])
          expect(translations[locale][field].trim().length).toBeGreaterThan(0);
      }
    }
  }
}

it("production initialization seeds only localized taxonomy and working internal navigation", async () => {
  const { tx, records } = recorder();
  await seedStorefrontContent(tx, false);
  expect([...records.keys()]).toEqual([
    "product_categories",
    "product_labels",
    "layout_header_navs",
  ]);
  const categories = records.get("product_categories")!;
  expect(categories).toHaveLength(
    productCategoriesData.reduce((n, row) => n + 1 + (row.children?.length ?? 0), 0),
  );
  expect(records.get("product_labels")).toHaveLength(productLabelsData.length);
  for (const row of [...categories, ...records.get("product_labels")!])
    expect(row.pictureUrl).toBeUndefined();
  for (const nav of records.get("layout_header_navs")!) {
    expect(nav.href).toMatch(/^\/category\/\d+$/);
    expect(categories.some((category) => nav.href === "/category/" + category.id)).toBe(true);
  }
  assertTranslations(records);
});

it("demo initializes complete localized placeholder catalog and related visual content", async () => {
  const { tx, records } = recorder();
  await seedStorefrontContent(tx, true);
  expect(records.get("products")).toHaveLength(productsData.length);
  expect(records.get("product_skus")).toHaveLength(productSkusData.length);
  expect(records.get("layout_quick_links")).toHaveLength(6);
  expect(records.get("videos")).toHaveLength(16);
  assertTranslations(records);
  for (const sku of records.get("product_skus")!) {
    const product = records.get("products")!.find((p) => p.id === sku.productId)!;
    const map = product.attributeTranslations as Record<
      string,
      Record<string, { name: string; values: Record<string, string> }>
    >;
    for (const { name, value } of sku.attributes as { name: string; value: string }[]) {
      for (const locale of ["zh-TW", "en", "ar"]) {
        expect(map[locale][name].name).toBeTruthy();
        expect(map[locale][name].values[value]).toBeTruthy();
      }
    }
  }
  for (const product of records.get("products")!)
    for (const group of (product.staticDetails ?? []) as {
      name: string;
      translations: Record<string, { name: string }>;
    }[]) {
      for (const locale of ["zh-TW", "en", "ar"])
        expect(group.translations[locale].name).toBeTruthy();
    }
});
