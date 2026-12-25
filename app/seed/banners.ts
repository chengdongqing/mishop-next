import { BannerType } from "@/enums/banner";
import type { Transaction } from "@/infrastructure/database";
import {
  bannersData,
  brickPromotionsData,
  carouselsData,
  promotionsData,
} from "@/lib/placeholder-data";
import { banners } from "@/lib/schema";

export async function seedBanners(db: Transaction) {
  const values: (typeof banners.$inferInsert)[] = [];
  carouselsData.forEach((banner, index) => {
    values.push({
      ...banner,
      type: BannerType.HOME_HERO,
      sortNo: index + 1,
    });
  });
  promotionsData.forEach((banner, index) => {
    values.push({
      ...banner,
      type: BannerType.HOME_HERO_SUB,
      sortNo: index + 1,
    });
  });
  bannersData.forEach((banner, index) => {
    values.push({
      ...banner,
      type: BannerType.HOME_BANNER,
      sortNo: index + 1,
    });
  });
  brickPromotionsData.forEach(({ categoryId, ...banner }, index) => {
    values.push({
      ...banner,
      associatedId: categoryId,
      type: BannerType.HOME_BRICK,
      sortNo: index + 1,
    });
  });
  await db.insert(banners).values(values);
}
