import { changePublication } from "@/modules/admin/publish";
import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import { readCatalog } from "@/modules/admin/catalog";
import { createOrderReview, findOrderReview } from "@/services/order-reviews";
import { createProductReview, findReviews } from "@/services/product-reviews";

vi.mock("@/modules/auth/session", () => ({
  currentUserId: async () => 1,
  requireUserId: async () => 1,
}));
vi.mock("next/navigation", () => ({
  forbidden: () => {
    throw Error("403");
  },
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "后台授权与撤权、评价归属、重复提交和匿名展示",
  async () => {
    const pool = mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 1 });
    const previous = globalThis.mishopDatabase;
    try {
      globalThis.mishopDatabase = drizzle({ client: pool, schema, mode: "default" });
      for (const table of [
        schema.adminReaders,
        schema.publicationEvents,
        schema.layoutBricks,
        schema.layoutBrickTabs,
        schema.layoutBrickTabItems,
        schema.productLabelRelations,
        schema.productCategories,
        schema.products,
        schema.productSkus,
        schema.productSkuCosts,
        schema.orders,
        schema.orderItems,
        schema.orderReviews,
        schema.productReviews,
        schema.users,
      ]) {
        const { name, columns } = getTableConfig(table);
        const fields = columns.map((c) =>
          c.name === "id"
            ? "id INT AUTO_INCREMENT PRIMARY KEY"
            : `\`${c.name}\` ${c.getSQLType()} NULL`,
        );
        await pool.query(`CREATE TEMPORARY TABLE ${name} (${fields.join(",")}) ENGINE=InnoDB`);
      }
      await pool.query("INSERT INTO products(id,name,enabled) VALUES (1,'A',1),(2,'B',0)");
      await pool.query("INSERT INTO product_skus(product_id,stocks) VALUES (1,0),(1,0)");
      await expect(readCatalog(1)).rejects.toThrow("403");
      await pool.query(
        "INSERT INTO admin_readers(user_id,can_publish,can_read_catalog) VALUES (1,0,1)",
      );
      expect((await readCatalog(1)).items).toMatchObject([
        { id: 2, stock: null, variants: 0 },
        { id: 1, stock: "0", variants: 2 },
      ]);
      const publish = () => changePublication({ productId: 1, expected: true });
      expect((await publish()).ok).toBe(false);
      await pool.query("UPDATE admin_readers SET can_publish=1");
      expect((await readCatalog(1)).canPublish).toBe(true);
      expect((await publish()).ok).toBe(true);
      expect((await publish()).ok).toBe(false);
      expect((await readCatalog(1)).items[1].enabled).toBe(false);
      expect(
        (
          await pool.query(
            "SELECT actor_id,product_id,previous_enabled,enabled FROM catalog_publication_events",
          )
        )[0],
      ).toEqual([{ actor_id: 1, product_id: 1, previous_enabled: 1, enabled: 0 }]);
      await pool.query(
        "ALTER TABLE catalog_publication_events ADD COLUMN forced_failure INT NOT NULL",
      );
      await pool.query("UPDATE products SET enabled=1 WHERE id=1");
      await expect(publish()).rejects.toThrow();
      expect((await readCatalog(1)).items[1].enabled).toBe(true);
      await pool.query("UPDATE products SET enabled=0 WHERE id=1");
      await pool.query("INSERT INTO products(id,name,enabled) VALUES ?", [
        Array.from({ length: 20 }, (_, index) => [index + 3, "extra" + index, 1]),
      ]);
      const firstPage = await readCatalog(1);
      expect(firstPage.items).toHaveLength(20);
      expect(firstPage.hasNext).toBe(true);
      const lastPage = await readCatalog(2);
      expect(lastPage.hasNext).toBe(false);
      expect(lastPage.items).toMatchObject([
        { id: 2, variants: 0, stock: null },
        { id: 1, variants: 2, stock: "0" },
      ]);
      await expect(readCatalog(3)).rejects.toThrow("404");
      await pool.query("DELETE FROM admin_readers");
      expect((await publish()).ok).toBe(false);
      await expect(readCatalog(1)).rejects.toThrow("403");
      await pool.query("INSERT INTO users(id,name,phone) VALUES (1,'private','13900000000')");
      await pool.query(
        "INSERT INTO orders(id,user_id,status,is_reviewed) VALUES (1,2,'completed',0),(2,1,'pending_payment',0),(3,1,'completed',0)",
      );
      await pool.query("INSERT INTO order_items(order_id,product_id) VALUES (1,1),(2,1),(3,1)");
      const review = { rating: 5, isAnonymous: true };
      const service = { packagingRating: 5, serviceRating: 5, speedRating: 5, isAnonymous: false };
      for (const id of [1, 2]) {
        await expect(findOrderReview(id)).rejects.toThrow("404");
        expect((await createOrderReview(id, service)).ok).toBe(false);
        expect((await createProductReview(id, 1, review)).ok).toBe(false);
      }
      expect((await createProductReview(3, 2, review)).ok).toBe(false);
      expect((await createOrderReview(3, service)).ok).toBe(true);
      expect((await createOrderReview(3, service)).ok).toBe(false);
      expect((await createProductReview(3, 1, review)).ok).toBe(true);
      expect((await createProductReview(3, 1, review)).ok).toBe(false);
      expect((await findOrderReview(3)).items[0].rating).toBe(5);
      expect((await findReviews({ productId: 1 })).data).toEqual([]);
      await pool.query("UPDATE products SET enabled=1 WHERE id=1");
      const [entry] = (await findReviews({ productId: 1 })).data;
      expect(entry.user.name).toBe("匿名用户");
      expect(entry).not.toHaveProperty("userId");
      expect(entry).not.toHaveProperty("orderId");
    } finally {
      globalThis.mishopDatabase = previous;
      await pool.end();
    }
  },
);
