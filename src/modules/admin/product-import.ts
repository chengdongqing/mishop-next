import { eq } from "drizzle-orm";
import { currentUserId } from "@/modules/auth/session";
import { adminReaders, products } from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { readMiProductLink } from "@/modules/products/mi-product-link";
import { parseStaticImport, type ImportedProduct } from "@/modules/products/static-import";

export async function previewProvidedProduct(raw: unknown): Promise<Result<ImportedProduct>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const db = getDatabase();
  const [grant] = await db
    .select({
      read: adminReaders.canReadCatalog,
      create: adminReaders.canCreateProduct,
      edit: adminReaders.canEditCatalog,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, actorId));
  if (!grant?.read || !grant.create || !grant.edit) return Result.fail("没有导入商品权限");
  if (typeof raw === "string") {
    const mapped = await readMiProductLink(raw);
    if (!mapped.ok) return mapped;
    raw = mapped.data;
  }
  const result = parseStaticImport(raw, true);
  if (!result.ok) return result;
  if (!result.data.variants.length) return Result.fail("原始商品数据没有完整的可导入销售规格");
  const [existing] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.importSource, result.data.importSource))
    .limit(1);
  if (existing) return Result.fail("该商品已导入 #" + existing.id + "，请在商品管理中编辑");
  return result;
}
