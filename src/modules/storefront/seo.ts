import "server-only";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, products, productCategories, storefrontSeoSettings } from "@/lib/schema";
import { publicData } from "./public-cache";
import { defaultSeo, pageSeo, parseSeo, type SeoSettings } from "./seo-model";

export const SEO_TAG = "shop:seo";
export async function readSeo(scope = "global"): Promise<SeoSettings> {
  return publicData(["seo", scope], [SEO_TAG + ":" + scope], async () => {
    const [row] = await getDatabase()
      .select()
      .from(storefrontSeoSettings)
      .where(eq(storefrontSeoSettings.scope, scope));
    return parseSeo(row) ?? defaultSeo;
  });
}
export async function catalogSeo(
  scope: string,
  fallback: string,
  name: string,
  content?: string | null,
  label?: string,
) {
  const [global, local] = await Promise.all([readSeo(), readSeo(scope)]);
  return pageSeo(global, local, fallback, name, content, label);
}
export async function siteTitle(fallback: string) {
  return (await readSeo()).siteTitle || fallback;
}

export async function saveSeo(settings: SeoSettings, actorId: number, scope: string) {
  return getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({ allowed: adminReaders.canManageAppearance })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actorId))
      .for("share");
    if (!grant?.allowed) return false;
    await tx
      .insert(storefrontSeoSettings)
      .values({ scope, ...settings, updatedBy: actorId })
      .onDuplicateKeyUpdate({ set: { ...settings, updatedBy: actorId } });
    return true;
  });
}

export async function existsSeoTarget(scope: string) {
  if (scope === "global") return true;
  const [kind, id] = scope.split(":");
  const table = kind === "product" ? products : productCategories;
  const [row] = await getDatabase()
    .select({ id: table.id })
    .from(table)
    .where(eq(table.id, Number(id)))
    .limit(1);
  return !!row;
}
