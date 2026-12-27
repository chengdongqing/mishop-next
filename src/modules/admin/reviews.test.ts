import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { moderateReview, readAdminReviews } from "./reviews";
import { findReviews, countReviews } from "@/services/product-reviews";
const mock = vi.hoisted(() => ({ actor: 4 }));
vi.mock("@/modules/auth/session", () => ({
  currentUserId: async () => mock.actor,
  requireUserId: async () => mock.actor,
}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "审核权限、显示和隐藏、审核历史及前台评价统计一致",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.productReviews,
        schema.products,
        schema.reviewModerationEvents,
        schema.users,
        schema.adminReaders,
      );
      await client.query("INSERT INTO products(id,name,enabled) VALUES(1,'测试手机',1)");
      await client.query("INSERT INTO users(id,name,phone) VALUES(3,'匿名测试','13800000001')");
      await client.query(
        "INSERT INTO product_reviews(id,product_id,order_id,user_id,rating,content,visible,is_anonymous) VALUES(1,1,1,3,1,'正常差评',1,1),(2,1,2,3,5,'测试违规',1,1)",
      );
      await client.query("INSERT INTO admin_readers(user_id,can_manage_reviews) VALUES(4,0),(7,1)");
      expect((await moderateReview({ id: 2, expected: true, reason: "垃圾信息" })).ok).toBe(false);
      mock.actor = 7;
      expect((await moderateReview({ id: 2, expected: true, reason: "垃圾信息" })).ok).toBe(true);
      expect((await moderateReview({ id: 2, expected: true, reason: "重复" })).ok).toBe(false);
      const list = await findReviews({ productId: 1 });
      expect(list.data.map((r) => r.content)).toEqual(["正常差评"]);
      expect(list.data[0].user.name).toBe("匿名用户");
      const stats = await countReviews(1);
      expect(stats.totalCount).toBe(1);
      expect(stats.positiveCount).toBe(0);
      const hidden = await readAdminReviews(1, { keyword: "2", visible: false });
      expect(hidden.total).toBe(1);
      expect(hidden.rows[0].author.name).toBe("匿名用户");
      expect(hidden.events[2]?.length).toBe(1);
      expect((await moderateReview({ id: 2, expected: false, reason: "审核纠正" })).ok).toBe(true);
      expect((await countReviews(1)).totalCount).toBe(2);
      await client.query("UPDATE products SET enabled=0 WHERE id=1");
      expect((await findReviews({ productId: 1 })).data).toEqual([]);
      expect((await countReviews(1)).totalCount).toBe(0);
    } finally {
      await client.end();
    }
  },
);
