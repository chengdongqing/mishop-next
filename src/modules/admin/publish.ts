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

export async function changePublication(
  input: unknown,
): Promise<Result<{ version: string; enabled: boolean }>> {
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
    const snapshot = await lockedCatalog(tx, productId);
    if (!snapshot) return Result.fail("商品不存在");
    // When an editor retains a draft, only our own publication transition may
    // advance the draft version. Never bless somebody else's intervening edit.
    if (parsed.data.version !== undefined && version(snapshot) !== parsed.data.version)
      return Result.fail(
        enabled ? "请刷新并核对最新规格后再上架" : "商品资料或库存已变化，请刷新后重新核对",
      );
    let prices = {};
    if (enabled) {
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
    const updated = await lockedCatalog(tx, productId);
    if (!updated) throw new Error("商品读取失败");
    return Result.ok({ version: version(updated), enabled });
  });
  return committed;
}

// List publication must review the same snapshot that changePublication verifies under lock.
export async function readPublicationReview(productId: number) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  if (!Number.isSafeInteger(productId) || productId < 1) return Result.fail("商品信息无效");
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ read: adminReaders.canReadCatalog, publish: adminReaders.canPublish })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.read || !grant.publish) return Result.fail("没有商品上下架权限");
    const snapshot = await lockedCatalog(tx, productId);
    if (!snapshot || snapshot.enabled) return Result.fail("商品状态已变化，请刷新后重试");
    const check = await publicationCheck(tx, snapshot);
    if (!check.ok) return check;
    return Result.ok({
      name: snapshot.name,
      version: version(snapshot),
      variants: snapshot.variants.map(({ id, name, price, stocks }) => ({
        id,
        name,
        price,
        stocks,
      })),
    });
  });
}
