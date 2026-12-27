import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readCatalog } from "./catalog";
import { findBricks } from "@/modules/storefront/content";
import { searchProducts } from "@/modules/products/read";
import { productQuery } from "@/modules/products/query";
import { floorDestination } from "@/modules/products/discovery";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it("跨子类走共同父类，跨根或缺失类目才回退到运营关键词", () => {
  expect(
    floorDestination(
      [
        { id: 201, parentId: 2 },
        { id: 202, parentId: 2 },
      ],
      "电脑",
    ),
  ).toBe("/search?categoryId=2");
  expect(
    floorDestination(
      [
        { id: 1, parentId: 0 },
        { id: 2, parentId: 0 },
      ],
      "A&B",
    ),
  ).toBe("/search?q=A%26B");
  expect(floorDestination([{ id: null, parentId: null }], "abc")).toBe("/search?q=abc");
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "同一楼层从首页到搜索再到后台，区分无规格、无货、可售和下架",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.products,
        schema.productCategories,
        schema.productSkus,
        schema.productSkuCosts,
        schema.productLabelRelations,
        schema.layoutBricks,
        schema.layoutBrickTabs,
        schema.layoutBrickTabItems,
        schema.banners,
        schema.orders,
        schema.orderItems,
      );
      await client.query(
        "INSERT INTO admin_readers(user_id,can_publish,can_read_catalog) VALUES (42,0,1)",
      );
      await client.query(
        "INSERT INTO product_categories(id,parent_id,name) VALUES (16,0,'音乐'),(1601,16,'耳机')",
      );
      await client.query(
        "INSERT INTO products(id,name,category_id,enabled,price) VALUES (1,'A',1601,1,20),(2,'B',1601,1,30),(3,'C',1601,1,40),(4,'D',1601,0,50)",
      );
      await client.query(
        "INSERT INTO product_skus(product_id,stocks,price,original_price) VALUES (2,0,30,40),(3,1,40,50)",
      );
      await client.query("INSERT INTO layout_bricks(id,name) VALUES (1,'智能穿戴')");
      await client.query("INSERT INTO layout_brick_tabs(id,parent_id,name) VALUES (1,1,'耳机')");
      await client.query(
        "INSERT INTO layout_brick_tab_items(parent_id,product_id) VALUES (1,1),(1,2),(1,3),(1,4)",
      );
      const tab = (await findBricks())[0].children[0];
      expect(tab.href).toBe("/search?categoryId=16&subCategoryId=1601");
      expect(tab.children.map((p) => p.availability)).toEqual([
        "unconfigured",
        "sold-out",
        "available",
      ]);
      const params = Object.fromEntries(new URL(tab.href, "http://localhost").searchParams);
      const result = await searchProducts(productQuery(params).request);
      expect(result.data.map((p) => p.availability)).toEqual([
        "available",
        "sold-out",
        "unconfigured",
      ]);
      expect(
        (await readCatalog(1, false, "/admin/products", { filter: "available" })).items.map(
          (item) => item.id,
        ),
      ).toEqual([3]);
      expect(
        (await readCatalog(1, false, "/admin/products", { filter: "out-of-stock" })).items.map(
          (item) => item.id,
        ),
      ).toEqual([2]);
      expect(
        (await readCatalog(1, false, "/admin/products", { filter: "unpublished" })).items.map(
          (item) => item.id,
        ),
      ).toEqual([4]);
      expect(
        (await readCatalog(1, false, "/admin/products", { query: "B" })).items.map(
          (item) => item.id,
        ),
      ).toEqual([2]);
      expect(
        (
          await readCatalog(1, false, "/admin/products", {
            category: 16,
            sort: "price",
            direction: "asc",
          })
        ).items.map((item) => item.id),
      ).toEqual([1, 2, 3, 4]);
      expect(
        (await readCatalog(1, false, "/admin/products", { sort: "stock", direction: "desc" }))
          .items[0].id,
      ).toBe(3);
      expect(await readCatalog(1, true)).toMatchObject({
        total: 1,
        pageSize: 20,
        canPublish: false,
        items: [{ id: 1, variants: 0, placements: ["智能穿戴 · 耳机"] }],
      });
    } finally {
      await client.end();
    }
  },
);
