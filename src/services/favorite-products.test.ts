import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { temporaryTables } from "@/tests/temporary-tables";
import {
  deleteFavoriteProduct,
  existsFavoriteProduct,
  findFavoriteProducts,
} from "./favorite-products";
vi.mock("@/modules/auth/session", () => ({ requireUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "切换规格后按商品取消收藏，保留其他用户和同用户的其他商品",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(client, schema.favoriteProducts);
      await client.query(
        "INSERT INTO favorite_products(user_id,product_id,sku_id) VALUES(42,7,88),(43,7,88),(42,9,7)",
      );
      expect(await existsFavoriteProduct(7)).toBe(true);
      await deleteFavoriteProduct(7);
      expect(await existsFavoriteProduct(7)).toBe(false);
      expect((await findFavoriteProducts()).map((row) => row.productId)).toEqual([9]);
      expect(await db.$count(schema.favoriteProducts)).toBe(2);
    } finally {
      await client.end();
    }
  },
);
