import { BannerType } from "@/enums/banner";
import { getDatabase } from "@/infrastructure/database";
import { banners } from "@/lib/schema";
import { and, eq } from "drizzle-orm";

export async function findBannersByType(type: BannerType, limit: number = -1) {
  return getDatabase()
    .select()
    .from(banners)
    .where(and(eq(banners.type, type), eq(banners.enabled, true)))
    .orderBy(banners.sortNo, banners.id)
    .limit(limit);
}
