import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { importProductDraft, createProductDraft } from "./product-create";
import { findProductDetails } from "@/modules/products/read";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "可创建商品草稿，禁止无权或不存在分类、草稿不出现在商城",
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
        schema.catalogEditEvents,
        schema.productSkus,
        schema.users,
      );
      const input = {
        name: "样品草稿",
        categoryId: 1,
        pictureUrl: "",
        slug: "demo-draft",
        description: null,
      };
      await client.query("INSERT INTO admin_readers(user_id,can_create_product) VALUES(42,0)");
      expect((await createProductDraft(input)).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_create_product=1");
      expect((await createProductDraft(input)).ok).toBe(false);
      await client.query(
        "INSERT INTO product_categories(id,name,parent_id) VALUES(1,'分类测试',0)",
      );
      const result = await createProductDraft(input);
      expect(result.ok).toBe(true);
      expect((await db.select().from(schema.products))[0]).toMatchObject({
        name: input.name,
        enabled: false,
        price: "0.00",
        slug: input.slug,
      });
      expect(await findProductDetails(input.slug)).toBeNull();
      expect(await db.select().from(schema.catalogEditEvents)).toHaveLength(1);
      const source = "mi:1234";
      const imported = {
        name: "导入测试",
        categoryId: 1,
        source,
        pictureUrl: "/uploads/test.jpg",
        description: "样品",
        staticDetails: [
          { name: "商品详情", children: ["/uploads/a.jpg", "/uploads/a.jpg"] },
          { name: "规格参数", children: ["/uploads/b.png"] },
        ],
        variants: [
          {
            name: "黑色",
            attributes: [
              { name: "颜色", value: "黑" },
              { name: "容量", value: "128" },
            ],
            price: "99.9",
            initialStock: 7,
            pictureUrl: "/uploads/black.png",
          },
          {
            name: "白色",
            attributes: [
              { name: "颜色", value: "白" },
              { name: "容量", value: "128" },
            ],
            price: "89.99",
            pictureUrl: "",
          },
        ],
      };
      expect((await importProductDraft(imported)).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_read_catalog=1, can_edit_catalog=1");
      for (const override of [
        { variants: [] },
        { pictureUrl: "http://localhost:3000/a" },
        { variants: [...imported.variants, { ...imported.variants[0], name: "重复" }] },
        { variants: [{ ...imported.variants[0], price: "0" }] },
      ]) {
        expect((await importProductDraft({ ...imported, ...override })).ok).toBe(false);
      }
      const saved = await importProductDraft(imported);
      expect(saved.ok).toBe(true);
      const [item] = (await db.select().from(schema.products)).filter(
        (p) => p.importSource === source,
      );
      expect(item).toMatchObject({
        enabled: false,
        price: "89.99",
        hasMultipleSkus: true,
        staticDetails: [
          { name: "商品详情", children: ["/uploads/a.jpg"] },
          { name: "规格参数", children: ["/uploads/b.png"] },
        ],
      });
      expect(await db.select().from(schema.productSkus)).toMatchObject([
        { stocks: 7, price: "99.90", pictureUrl: "/uploads/black.png" },
        { stocks: 0, price: "89.99", pictureUrl: "/uploads/test.jpg" },
      ]);
      expect((await importProductDraft({ ...imported, name: "新名字", source })).ok).toBe(false);
      await client.query("ALTER TABLE product_skus ADD UNIQUE KEY test_failure(name)");
      expect(
        (
          await importProductDraft({
            ...imported,
            name: "事务回滚",
            source: "mi:5678",
          })
        ).ok,
      ).toBe(false);
      expect(await db.$count(schema.products)).toBe(2);
      expect(await db.$count(schema.catalogEditEvents)).toBe(2);
    } finally {
      await client.end();
    }
  },
);
