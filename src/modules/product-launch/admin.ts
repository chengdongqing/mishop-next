import {
  rankProductIds,
  rankedProductFilter,
  rankedProductOrder,
} from "@/modules/products/admin-search";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { products, adminReaders, contentEditEvents } from "@/lib/schema";
import { canManageCampaign } from "@/modules/admin/admin-permissions";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { getDatabase, type Database } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { forbidden } from "next/navigation";
import { Result } from "@/lib/result";
import { z } from "zod";
import { launchFields, databaseClock } from "./policy";

const input = z.object({
  productId: z.number().int().positive(),
  status: z.enum(["scheduled", "paused", "ordinary"]),
  startsAt: z.string().datetime({ offset: true }).nullable(),
  expected: z.object({
    status: z.enum(["scheduled", "paused"]).nullable(),
    startsAt: z.string().nullable(),
  }),
});
export async function requireLaunchAdmin() {
  const grant = await requireCatalogReader("/admin/product-launches");
  if (!canManageCampaign(grant, grant.canManageLaunches)) forbidden();
}
const catalogProjection = {
  id: products.id,
  name: products.name,
  pictureUrl: products.pictureUrl,
  price: products.price,
  enabled: products.enabled,
  stock: sql<number>`coalesce((select sum(s.stocks) from product_skus s where s.product_id=products.id AND s.deleted_at IS NULL),0)`,
};
export async function readLaunchAdmin() {
  await requireLaunchAdmin();
  const db = getDatabase();
  return db
    .select({
      ...catalogProjection,
      ...launchFields,
    })
    .from(products)
    .where(isNotNull(products.launchStatus))
    .orderBy(products.launchStartsAt, products.id)
    .limit(200);
}
export async function findLaunchProducts(keyword: string) {
  await requireLaunchAdmin();
  const q = z.string().max(100).parse(keyword).trim();
  const db = getDatabase();
  const ranked = await rankProductIds(db, q, "public");
  return db
    .select(catalogProjection)
    .from(products)
    .where(
      and(
        eq(products.enabled, true),
        isNull(products.launchStatus),
        rankedProductFilter(products.id, ranked),
      ),
    )
    .orderBy(rankedProductOrder(products.id, ranked) ?? products.name, products.id)
    .limit(30);
}
export async function saveLaunch(db: Database, userId: number, raw: unknown) {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return Result.fail("活动配置无效");
  const d = parsed.data;
  try {
    return await db.transaction(async (tx) => {
      const [grant] = await tx
        .select({
          content: adminReaders.canManageLaunches,
          canEditCatalog: adminReaders.canEditCatalog,
          canPublish: adminReaders.canPublish,
        })
        .from(adminReaders)
        .where(eq(adminReaders.userId, userId))
        .for("share");
      if (!grant || !canManageCampaign(grant, grant.content)) return Result.fail("权限不足");
      // Same product row lock used by all purchase gates and flash activation.
      const [old] = await tx
        .select({ id: products.id, enabled: products.enabled, ...launchFields })
        .from(products)
        .where(eq(products.id, d.productId))
        .for("update");
      if (
        !old ||
        old.launchStatus !== d.expected.status ||
        old.launchStartsAt !== d.expected.startsAt
      )
        return Result.fail("商品配置已变化，请刷新重试");
      let startsAt: string | null = null;
      if (d.status !== "ordinary") {
        if (!d.startsAt || !old.enabled) return Result.fail("请选择已上架商品和开售时间");
        const start = Date.parse(d.startsAt);
        const now = await databaseClock(tx);
        if (!Number.isFinite(start) || start < 0 || start > now + 366 * 86400000)
          return Result.fail("开售时间无效");
        if (d.status === "scheduled" && old.launchStatus === null && start <= now)
          return Result.fail("新品开售时间必须晚于当前时间");
        // Existing enabled flash slots cannot start before a new embargo. This read
        // happens after the product lock; flash activation itself acquires SHARE.
        const [conflicts] = await tx.execute(
          sql`SELECT s.id FROM flash_sale_sessions s JOIN flash_sale_items i ON i.session_id=s.id JOIN product_skus sku ON sku.id=i.sku_id WHERE sku.product_id=${d.productId} AND sku.deleted_at IS NULL AND s.enabled=1 AND s.ends_at>UTC_TIMESTAMP(3) AND (${d.status}='paused' OR s.starts_at<${new Date(start).toISOString().replace("T", " ").slice(0, 23)}) LIMIT 1`,
        );
        if ((conflicts as unknown as unknown[]).length)
          return Result.fail("请先调整冲突的闪购场次");
        startsAt = new Date(start).toISOString().replace("T", " ").slice(0, 23);
      }
      await tx
        .update(products)
        .set({ launchStatus: d.status === "ordinary" ? null : d.status, launchStartsAt: startsAt })
        .where(eq(products.id, d.productId));
      await tx.insert(contentEditEvents).values({
        actorId: userId,
        resource: "product-launch",
        resourceId: d.productId,
        beforeData: old,
        afterData: { status: d.status, startsAt },
      });
      return Result.ok();
    });
  } catch {
    return Result.fail("无法保存活动，请重试");
  }
}
export async function saveLaunchAdmin(raw: unknown) {
  const userId = await currentUserId();
  if (!userId) return Result.fail("权限不足");
  return saveLaunch(getDatabase(), userId, raw);
}
