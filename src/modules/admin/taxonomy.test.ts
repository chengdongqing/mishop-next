import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readTaxonomy, saveTaxonomy } from "./taxonomy";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "分类标签真实管理、两级约束、关联一致、操作日志及授权",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.contentEditEvents,
        schema.productCategories,
        schema.productLabels,
        schema.products,
        schema.productLabelRelations,
      );
      await client.query(
        "INSERT INTO admin_readers(user_id,can_manage_taxonomy,can_read_catalog) VALUES(42,1,1)",
      );
      await client.query(
        "INSERT INTO product_categories(id,name,parent_id,sort_no) VALUES(1,'手机',0,1),(2,'平板',0,2),(3,'旗舰',1,1)",
      );
      await client.query("INSERT INTO products(id,category_id,name) VALUES(1,3,'测试商品')");
      await client.query("INSERT INTO product_labels(id,category_id,name) VALUES(1,3,'高端')");
      await client.query("INSERT INTO product_label_relations(product_id,label_id) VALUES(1,1)");
      expect(
        (
          await saveTaxonomy({
            kind: "category",
            id: 1,
            name: "手机",
            parentId: 2,
            sortNo: 1,
            pictureUrl: "",
          })
        ).ok,
      ).toBe(false);
      expect(
        (
          await saveTaxonomy({
            kind: "category",
            name: "三级",
            parentId: 3,
            sortNo: 1,
            pictureUrl: "",
          })
        ).ok,
      ).toBe(false);
      expect(
        (await saveTaxonomy({ kind: "label", id: 1, name: "高端", categoryId: 2, pictureUrl: "" }))
          .ok,
      ).toBe(false);
      expect(
        (
          await saveTaxonomy({
            kind: "category",
            name: "配件",
            parentId: 1,
            sortNo: 3,
            pictureUrl: "",
          })
        ).ok,
      ).toBe(true);
      expect(
        (await saveTaxonomy({ kind: "label", name: "便携", categoryId: 2, pictureUrl: "" })).ok,
      ).toBe(true);
      const result = await readTaxonomy();
      expect(result.categories).toHaveLength(4);
      expect(result.labels.find((l) => l.id === 1)?.products).toBe(1);
      expect(await db.select().from(schema.contentEditEvents)).toHaveLength(2);
      await client.query("UPDATE admin_readers SET can_manage_taxonomy=0");
      expect(
        (
          await saveTaxonomy({
            kind: "category",
            name: "禁止",
            parentId: 0,
            sortNo: 1,
            pictureUrl: "",
          })
        ).ok,
      ).toBe(false);
    } finally {
      await client.end();
    }
  },
);
