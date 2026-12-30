import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { temporaryTables } from "@/tests/temporary-tables";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import {
  findProductDetails,
  findProductIntroduction,
  findProductCategories,
  searchProducts,
} from "./read";
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "多标签多规格只计一次，详情与搜索一致排除下架商品",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.products,
        schema.productSkus,
        schema.productLabelRelations,
      );
      await client.query(
        "INSERT INTO products (id,name,slug,enabled,created_at) VALUES (1,'A','a',true,now()),(2,'B','b',true,now()),(3,'C','c',false,now())",
      );
      await client.query(
        "INSERT INTO product_skus (id,product_id,stocks,picture_url) VALUES (1,1,1,'a'),(2,1,2,'b'),(3,2,0,'c'),(4,3,1,'d')",
      );
      await client.query(
        "INSERT INTO product_label_relations (product_id,label_id) VALUES (1,1),(1,2)",
      );
      await client.query(
        "INSERT INTO product_skus (id,product_id,stocks,picture_url,deleted_at) VALUES (5,1,999,'deleted-image',now()),(6,2,1000,'deleted-sold-out-image',now())",
      );
      const result = await searchProducts({ size: 1 });
      expect(result.total).toBe(2);
      expect(result.data[0]).toMatchObject({ id: 2, availability: "sold-out" });
      const available = await searchProducts({ onlyAvailable: true });
      expect(available.total).toBe(1);
      expect(available.data[0].availability).toBe("available");
      expect(available.data[0].pictureUrls.sort()).toEqual(["a", "b"]);
      expect((await findProductDetails("a"))?.skus).toHaveLength(2);
      expect((await findProductDetails("1"))?.id).toBe(1);
      expect(await findProductDetails("c")).toBeNull();
      expect(await findProductDetails("3")).toBeNull();
    } finally {
      await client.end();
    }
  },
);

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "localizes product copy and tabs while preserving canonical SKU attributes/IDs",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.products,
        schema.productSkus,
        schema.productCategories,
        schema.dynamicProductPageBindings,
      );
      const template = "dynamic:111";
      await client.query(
        "INSERT INTO products(id,name,description,slug,enabled,detail_template,static_details,translations,attribute_translations,variant_media) VALUES (1,?,?,?,?,?,?,?,?,?)",
        [
          "原商品",
          "原简介",
          "canonical",
          true,
          template,
          JSON.stringify([
            { name: "详情", children: ["/a.png"], translations: { en: { name: "Details" } } },
          ]),
          JSON.stringify({ en: { name: "English Name", description: "English Description" } }),
          JSON.stringify({ en: { 颜色: { name: "Color", values: { 红色: "Red" } } } }),
          JSON.stringify({
            axis: "颜色",
            groups: [{ value: "红色", pictureUrl: "/red.png", gallery: ["/red-angle.png"] }],
          }),
        ],
      );
      await client.query(
        "INSERT INTO product_skus (id,product_id,name,stocks,picture_url,attributes,translations) VALUES (1,1,'红色',1,'/a.png',?,?)",
        [
          JSON.stringify([{ name: "颜色", value: "红色" }]),
          JSON.stringify({ en: { name: "Red option" } }),
        ],
      );
      await client.query(
        "INSERT INTO dynamic_product_page_bindings(product_id,slot,label,page_id,sort_no,translations) VALUES (1,'overview','概述',111,0,?)",
        [JSON.stringify({ en: { label: "Overview" } })],
      );
      await client.query(
        "INSERT INTO product_categories(id,parent_id,name,sort_no,translations) VALUES (2,0,'分类',1,?)",
        [JSON.stringify({ en: { name: "Category" } })],
      );
      expect(await findProductIntroduction(1, "tagged", "en")).toMatchObject({
        name: "English Name",
        description: "English Description",
        slug: "canonical",
        staticDetails: [{ name: "Details" }],
        dynamicTabs: [{ label: "Overview", slug: "overview" }],
      });
      expect(await findProductIntroduction(1, "tagged", "ar")).toMatchObject({
        name: "原商品",
        description: "原简介",
        staticDetails: [{ name: "详情" }],
        dynamicTabs: [{ label: "概述" }],
      });
      expect(await findProductDetails("canonical", "en")).toMatchObject({
        name: "English Name",
        skus: [
          {
            id: 1,
            name: "红色",
            displayName: "Red option",
            pictureUrl: "/red.png",
            gallery: ["/red.png", "/red-angle.png"],
            attributes: [{ name: "颜色", value: "红色" }],
          },
        ],
      });
      expect((await searchProducts({ locale: "en" })).data[0]).toMatchObject({
        id: 1,
        slug: "canonical",
        name: "English Name",
        pictureUrls: ["/red.png"],
      });
      expect(await findProductCategories(0, "en")).toEqual([{ id: 2, name: "Category" }]);
    } finally {
      await client.end();
    }
  },
);
