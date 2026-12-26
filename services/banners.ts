import { BannerType } from "@/enums/banner";
import { getDatabase } from "@/infrastructure/database";
import { banners } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import { PUBLIC_TAGS, publicData } from "@/modules/storefront/public-cache";

export const bannerPublicFields = {
  id: banners.id,
  src: banners.src,
  href: banners.href,
  target: banners.target,
  associatedId: banners.associatedId,
};
export async function findBannersByType(type: BannerType, limit: number = -1) {
  return publicData(["banners", type, String(limit)], [PUBLIC_TAGS.banners], async () => {
    return getDatabase()
      .select(bannerPublicFields)
      .from(banners)
      .where(and(eq(banners.type, type), eq(banners.enabled, true)))
      .orderBy(banners.sortNo, banners.id)
      .limit(limit);
  });
}
