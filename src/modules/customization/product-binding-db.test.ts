import { baselineStatements } from "@/tests/schema-fixture";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { expect, it, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: vi.fn() }));
vi.mock("@pod/server/auth", () => ({ customizationPermission: vi.fn() }));
import fixture from "@/docs/examples/pod-campaign-text.json";
import { writeCustomizationDraft, writeNativePreviewPublication } from "./product-binding";

const url = process.env.EMPTY_CHECKOUT_DATABASE_URL;
const enabled = process.env.MISHOP_CUSTOMIZATION_BINDING_DB_TEST === "1";
it.skipIf(!enabled)(
  "persists ordered product-design drafts in 027/028 MySQL with CAS, FK and no commerce mutation",
  async () => {
    if (!url) throw Error("A fresh isolated mishop_test database is required");
    const parsed = new URL(url);
    if (
      parsed.protocol !== "mysql:" ||
      !["127.0.0.1", "localhost"].includes(parsed.hostname) ||
      parsed.pathname !== "/mishop_test" ||
      !parsed.port ||
      parsed.port === "3306"
    )
      throw Error("Refusing non-disposable database");
    const pool = mysql.createPool({ uri: url, connectionLimit: 4, multipleStatements: true });
    try {
      const [tables] = await pool.query<RowDataPacket[]>("SHOW TABLES");
      if (tables.length !== 0) throw Error("Refusing nonempty database");
      await pool.query(`
      CREATE TABLE users(id INT PRIMARY KEY, enabled BOOLEAN NOT NULL);
      CREATE TABLE admin_readers(user_id INT PRIMARY KEY,can_read_catalog BOOLEAN NOT NULL,can_edit_catalog BOOLEAN NOT NULL,can_publish BOOLEAN NOT NULL);
      CREATE TABLE products(id INT PRIMARY KEY,name VARCHAR(100) NOT NULL,price DECIMAL(10,2) NOT NULL,enabled BOOLEAN NOT NULL,stock INT NOT NULL,picture_url VARCHAR(200));
      INSERT INTO users VALUES(1,1),(2,1),(3,0);
      INSERT INTO admin_readers VALUES(1,1,1,1),(2,1,0,0),(3,1,1,1);
      INSERT INTO products(id,name,price,enabled,stock) VALUES(100,'普通商品',7.25,1,12),(101,'定制草稿',23.99,1,0);
    `);
      await pool.query(
        baselineStatements(
          "customization_meta",
          "customization_records",
          "customization_media",
        ).join(";\n"),
      );
      await pool.query(
        baselineStatements("product_customization_configs", "product_customization_designs").join(
          ";\n",
        ),
      );
      const template = structuredClone(
        fixture.products[0].printAreas[0].artwork.document.templates[0],
      );
      template.layers = template.layers.filter((layer) => ["text", "color"].includes(layer.type));
      for (const id of [7, 8])
        await pool.execute(
          "INSERT INTO customization_records(collection,id,payload) VALUES('custom_template',?,?)",
          [
            id,
            JSON.stringify({
              id,
              name: "设计 " + id,
              width: 500,
              high: 300,
              templates: [template],
            }),
          ],
        );
      await pool.execute(
        "INSERT INTO customization_records(collection,id,payload) VALUES('media',9,JSON_OBJECT('id',9))",
      );
      const [before] = await pool.query<RowDataPacket[]>("SELECT * FROM products ORDER BY id");
      await expect(
        writeCustomizationDraft(pool, 2, { productId: 101, revision: 0, artworkIds: [7] }),
      ).rejects.toThrow("没有编辑");
      await expect(
        writeCustomizationDraft(pool, 3, { productId: 101, revision: 0, artworkIds: [7] }),
      ).rejects.toThrow("没有编辑");
      await expect(
        writeCustomizationDraft(pool, 1, { productId: 999, revision: 0, artworkIds: [7] }),
      ).rejects.toThrow("商品不存在");
      await expect(
        writeCustomizationDraft(pool, 1, { productId: 101, revision: 0, artworkIds: [9] }),
      ).rejects.toThrow("不存在");
      expect(
        await writeCustomizationDraft(pool, 1, { productId: 101, revision: 0, artworkIds: [8, 7] }),
      ).toBe(1);
      const [links] = await pool.query<RowDataPacket[]>(
        "SELECT artwork_id,position FROM product_customization_designs WHERE product_id=101 ORDER BY position",
      );
      expect(links.map((row) => [row.artwork_id, row.position])).toEqual([
        [8, 0],
        [7, 1],
      ]);
      const race = await Promise.allSettled([
        writeCustomizationDraft(pool, 1, { productId: 101, revision: 1, artworkIds: [7, 8] }),
        writeCustomizationDraft(pool, 1, { productId: 101, revision: 1, artworkIds: [8] }),
      ]);
      expect(race.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(race.filter((result) => result.status === "rejected")).toHaveLength(1);
      // At least artwork 8 stays attached whichever concurrent writer won.
      await expect(
        pool.execute(
          "DELETE FROM customization_records WHERE collection='custom_template' AND id=8",
        ),
      ).rejects.toThrow();
      await expect(writeNativePreviewPublication(pool, 2, 101, 2, true)).rejects.toThrow(
        "没有发布",
      );
      await expect(writeNativePreviewPublication(pool, 1, 101, 2, true)).rejects.toThrow(
        "数据表尚未初始化",
      );
      const [published] = await pool.query<RowDataPacket[]>(
        "SELECT revision,published_revision,published_digest FROM product_customization_configs WHERE product_id=101",
      );
      expect(published[0]).toMatchObject({
        revision: 2,
        published_revision: null,
        published_digest: null,
      });
      expect(
        await writeCustomizationDraft(pool, 1, { productId: 101, revision: 2, artworkIds: [] }),
      ).toBe(3);
      const [stale] = await pool.query<RowDataPacket[]>(
        "SELECT revision,published_revision FROM product_customization_configs WHERE product_id=101",
      );
      expect(stale[0]).toMatchObject({ revision: 3, published_revision: null });
      expect(await writeNativePreviewPublication(pool, 1, 101, 3, false)).toBe(4);
      await pool.execute(
        "DELETE FROM customization_records WHERE collection='custom_template' AND id=8",
      );
      await pool.query(
        baselineStatements("product_skus", "product_customization_presentation").join(";\n"),
      );
      await pool.execute(
        "INSERT INTO product_skus(id,product_id,name,price,picture_url,gallery,attributes) VALUES(1000,101,'mapped',23.99,'/pod-demo/mug.svg',JSON_ARRAY(),JSON_ARRAY()),(1001,100,'wrong product',7.25,'/pod-demo/mug.svg',JSON_ARRAY(),JSON_ARRAY())",
      );
      const settings = {
        version: 1,
        mockups: [],
        display: {
          formMode: "inline",
          previewButton: false,
          mobilePreview: false,
          previewQuality: 0.8,
        },
        regions: [{ artworkId: 7, widthMm: (500 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
        skuRules: [{ skuId: 1000, designs: [{ artworkId: 7 }] }],
      };
      await expect(
        writeCustomizationDraft(pool, 1, {
          productId: 101,
          revision: 4,
          artworkIds: [7],
          presentation: { ...settings, skuRules: [{ skuId: 1001, designs: [{ artworkId: 7 }] }] },
        }),
      ).rejects.toThrow("配置无效");
      expect(
        await writeCustomizationDraft(pool, 1, {
          productId: 101,
          revision: 4,
          artworkIds: [7],
          presentation: settings,
        }),
      ).toBe(5);
      expect(await writeNativePreviewPublication(pool, 1, 101, 5, true)).toBe(6);
      const [presentations] = await pool.query<RowDataPacket[]>(
        "SELECT draft,published FROM product_customization_presentation WHERE product_id=101",
      );
      const parse = (x: unknown) => (typeof x === "string" ? JSON.parse(x) : x);
      expect(parse(presentations[0].draft)).toEqual(settings);
      expect(parse(presentations[0].published)).toEqual({
        ...settings,
        publishedSkuRevisions: [{ skuId: 1000, attributeRevision: 1 }],
      });
      await expect(
        writeCustomizationDraft(pool, 1, { productId: 101, revision: 5, artworkIds: [7] }),
      ).rejects.toThrow("已有更新");
      const [after] = await pool.query<RowDataPacket[]>("SELECT * FROM products ORDER BY id");
      expect(after).toEqual(before);
    } finally {
      await pool.end();
    }
  },
  30000,
);
