import { BannerType } from "@/enums/banner";
import { getDatabase } from "@/infrastructure/database";
import { banners } from "@/lib/schema";
import { eq } from "drizzle-orm";

export function findBannersByType(type: BannerType, limit: number = -1) {
  return getDatabase()
    .select()
    .from(banners)
    .where(eq(banners.type, type))
    .orderBy(banners.sortNo)
    .limit(limit);
}
