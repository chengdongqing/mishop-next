import { baselineColumnDefinition } from "@/tests/schema-fixture";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { expect, it } from "vite-plus/test";
import {
  applyPlan,
  fillMissing,
  parseManifest,
  planBackfill,
} from "../../scripts/backfill-storefront-translations-core";

const operator = [
  {
    table: "layout_header_navs",
    id: 1,
    source: { name: "手机" },
    translations: {
      "zh-CN": { name: "手机" },
      "zh-TW": { name: "手機" },
      en: { name: "Phones" },
      ar: { name: "هواتف" },
    },
  },
];
const catalog = {
  products: [
    {
      id: 1,
      source: { name: "手机", description: "全新", staticDetails: ["规格"] },
      translations: {
        en: { name: "Phone", description: "New" },
        "zh-TW": { name: "手機", description: "全新" },
        ar: { name: "هاتف", description: "جديد" },
      },
      attributeTranslations: { en: { 颜色: { name: "Color", values: { 黑: "Black" } } } },
      staticGroupTranslations: [{ name: "规格", translations: { en: { name: "Specifications" } } }],
    },
  ],
  skus: [
    {
      id: 7,
      productId: 1,
      source: { name: "黑色", attributes: [{ name: "颜色", value: "黑" }] },
      translations: { en: { name: "Black" } },
    },
  ],
  dynamicTabs: [
    {
      productId: 1,
      slot: "overview",
      source: { label: "概述" },
      translations: { en: { label: "Overview" } },
    },
  ],
};
it("allows only explicit operator rows, validates the canonical locale and SKU dictionary evidence", () => {
  expect(parseManifest(operator, catalog).rows).toHaveLength(4);
  expect(() => parseManifest([{ ...operator[0], table: "users" }], catalog)).toThrow("Unapproved");
  expect(() =>
    parseManifest([{ ...operator[0], translations: { "zh-CN": { name: "不同" } } }], catalog),
  ).toThrow("Default-language");
  expect(() =>
    parseManifest([{ ...operator[0], translations: { fr: { name: "French" } } }], catalog),
  ).toThrow("locale");
  expect(() =>
    parseManifest(operator, {
      ...catalog,
      products: [
        {
          ...catalog.products[0],
          attributeTranslations: { en: { 颜色: { values: { 红: "Red" } } } },
        },
      ],
    }),
  ).toThrow("canonical attribute value");
  expect(() => parseManifest([...operator, ...operator], catalog)).toThrow("Duplicate");
});
it("fills only missing fields including deep attribute dictionaries; existing edits and explicit clearing win", () => {
  expect(
    fillMissing(
      { en: { name: "Human", values: { A: "Old" }, description: "" } },
      { en: { name: "Machine", values: { A: "New", B: "New B" }, description: "New" } },
    ),
  ).toEqual({ en: { name: "Human", description: "", values: { A: "Old", B: "New B" } } });
  expect(fillMissing({ en: null }, { en: { name: "Machine" } })).toEqual({ en: null });
});
it.skipIf(process.env.MISHOP_BACKFILL_FIXTURE !== "1")(
  "applies additive schema and transactional missing-only translations on a disposable MySQL fixture",
  async () => {
    const raw = process.env.TEST_DATABASE_URL ?? "",
      url = new URL(raw);
    if (
      url.protocol !== "mysql:" ||
      url.hostname !== "127.0.0.1" ||
      url.pathname !== "/mishop_test" ||
      !url.port ||
      url.port === "3306"
    )
      throw Error("Isolated database required");
    const db = await mysql.createConnection({ uri: raw, multipleStatements: true });
    try {
      const [existing] = await db.query<RowDataPacket[]>("SHOW TABLES");
      expect(existing).toHaveLength(0);
      await db.query(`
      CREATE TABLE products(id INT PRIMARY KEY,name VARCHAR(100),description TEXT,static_details JSON,price DECIMAL(10,2));
      CREATE TABLE product_skus(id INT PRIMARY KEY,product_id INT,name VARCHAR(100),attributes JSON,stocks INT);
      CREATE TABLE dynamic_product_page_bindings(product_id INT,slot VARCHAR(64),label VARCHAR(100),page_id VARCHAR(36),PRIMARY KEY(product_id,slot));
      CREATE TABLE layout_header_navs(id INT PRIMARY KEY,name VARCHAR(100),href VARCHAR(255));
      CREATE TABLE product_categories(id INT PRIMARY KEY,name VARCHAR(100));
      CREATE TABLE product_labels(id INT PRIMARY KEY,name VARCHAR(100));
      CREATE TABLE layout_hero_categories(id INT PRIMARY KEY,name VARCHAR(100));
      CREATE TABLE layout_bricks(id INT PRIMARY KEY,name VARCHAR(100));
      CREATE TABLE layout_brick_tabs(id INT PRIMARY KEY,name VARCHAR(100));
      CREATE TABLE layout_quick_links(id INT PRIMARY KEY,title VARCHAR(100));
      CREATE TABLE videos(id INT PRIMARY KEY,title VARCHAR(100),description TEXT);
      CREATE TABLE flash_sale_sessions(id INT PRIMARY KEY,title VARCHAR(100));
      INSERT INTO products VALUES (1,'手机','全新',JSON_ARRAY(JSON_OBJECT('name','规格','children',JSON_ARRAY('/asset.png'))),123.45);
      INSERT INTO product_skus VALUES (7,1,'黑色',JSON_ARRAY(JSON_OBJECT('name','颜色','value','黑')),5);
      INSERT INTO dynamic_product_page_bindings VALUES(1,'overview','概述','preserved-page');
      INSERT INTO layout_header_navs VALUES(1,'手机','/phone');
    `);
      // Isolated source-schema tables derive translation columns directly
      // from the canonical schema; no duplicate production SQL definitions.
      for (const table of [
        "products",
        "product_skus",
        "dynamic_product_page_bindings",
        "layout_header_navs",
        "product_categories",
        "product_labels",
        "layout_hero_categories",
        "layout_bricks",
        "layout_brick_tabs",
        "layout_quick_links",
        "videos",
        "flash_sale_sessions",
      ]) {
        await db.query(
          "ALTER TABLE " + table + " ADD COLUMN " + baselineColumnDefinition(table, "translations"),
        );
      }
      await db.query(
        "ALTER TABLE products ADD COLUMN " +
          baselineColumnDefinition("products", "attribute_translations"),
      );
      await db.query(
        "UPDATE products SET translations=JSON_OBJECT('en',JSON_OBJECT('name','Human edit')) WHERE id=1",
      );
      await db.query("START TRANSACTION READ ONLY");
      const manifest = parseManifest(operator, catalog),
        dry = await planBackfill(db, manifest, false);
      expect(dry.entries).toHaveLength(4);
      await db.rollback();
      const [untouched] = await db.query<RowDataPacket[]>("SELECT translations FROM product_skus");
      expect(untouched[0].translations).toBeNull();
      await db.beginTransaction();
      const plan = await planBackfill(db, manifest, true);
      expect(plan.digest).toBe(dry.digest);
      await applyPlan(db, plan);
      await db.commit();
      const [p] = await db.query<RowDataPacket[]>("SELECT * FROM products");
      expect(p[0]).toMatchObject({
        name: "手机",
        description: "全新",
        price: "123.45",
        translations: { en: { name: "Human edit", description: "New" } },
      });
      expect(p[0].attribute_translations.en["颜色"]).toEqual({
        name: "Color",
        values: { 黑: "Black" },
      });
      expect(p[0].static_details).toEqual([
        {
          name: "规格",
          children: ["/asset.png"],
          translations: { en: { name: "Specifications" } },
        },
      ]);
      const [sku] = await db.query<RowDataPacket[]>("SELECT * FROM product_skus");
      expect(sku[0]).toMatchObject({
        stocks: 5,
        attributes: [{ name: "颜色", value: "黑" }],
        translations: { en: { name: "Black" } },
      });
      const [nav] = await db.query<RowDataPacket[]>("SELECT * FROM layout_header_navs");
      expect(nav[0].href).toBe("/phone");
      expect(nav[0].translations["zh-CN"]).toBeUndefined();
      const [tabs] = await db.query<RowDataPacket[]>("SELECT * FROM dynamic_product_page_bindings");
      expect(tabs[0]).toMatchObject({
        page_id: "preserved-page",
        label: "概述",
        translations: { en: { label: "Overview" } },
      });
      await db.query("START TRANSACTION READ ONLY");
      expect((await planBackfill(db, manifest, false)).entries).toHaveLength(0);
      await db.rollback();
      await db.query("UPDATE product_skus SET name='更改原文' WHERE id=7");
      await db.beginTransaction();
      await expect(planBackfill(db, manifest, true)).rejects.toThrow("Source changed");
      await db.rollback();
    } finally {
      await db.end();
    }
  },
);
