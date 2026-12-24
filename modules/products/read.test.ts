import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { temporaryTables } from "@/tests/temporary-tables";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { findProductDetails, searchProducts } from "./read";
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
