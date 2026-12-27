import { invalidateCatalogSearch } from "@/modules/products/search-revision";
import { lockedCatalog, publicationCheck, version } from "./editor";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, products, publicationEvents } from "@/lib/schema";
import { Result } from "@/lib/result";

const change = z.object({
  productId: z.number().int().positive(),
  expected: z.boolean(),
  version: z.string().optional(),
});

export async function changePublication(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const parsed = change.safeParse(input);
  if (!parsed.success) return Result.fail("商品信息无效");
  const { productId, expected } = parsed.data;
  const committed = await getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canPublish })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return Result.fail("没有商品上下架权限");
    const [product] = await tx
      .select({ enabled: products.enabled })
      .from(products)
      .where(eq(products.id, productId))
      .for("update");
    if (!product || product.enabled !== expected)
      return Result.fail("商品状态已变化，请刷新后重试");
    const enabled = !expected;
    let prices = {};
    if (enabled) {
      const snapshot = await lockedCatalog(tx, productId);
      if (!snapshot) return Result.fail("商品不存在");
      if (version(snapshot) !== parsed.data.version)
        return Result.fail("请刷新并核对最新规格后再上架");
      const check = await publicationCheck(tx, snapshot);
      if (!check.ok) return check;
      prices = check.data;
    }
    await tx
      .update(products)
      .set({ enabled, ...prices })
      .where(eq(products.id, productId));
    await tx
      .insert(publicationEvents)
      .values({ productId, actorId, previousEnabled: expected, enabled });
    return Result.ok<void>();
  });
  if (committed.ok) await invalidateCatalogSearch();
  return committed;
}
