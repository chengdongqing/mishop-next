import { seedTranslations } from "./translations";
import type { Transaction } from "@/infrastructure/database";
import {
  layoutBricksData,
  layoutBrickTabItemsData,
  layoutBrickTabsData,
  layoutHeaderNavItemsData,
  layoutHeaderNavsData,
  layoutHeroCategoriesData,
  layoutHeroCategoryItemsData,
  productCategoriesData,
} from "@/lib/placeholder-data";
import {
  layoutBricks,
  layoutBrickTabItems,
  layoutBrickTabs,
  layoutHeaderNavItems,
  layoutHeaderNavs,
  layoutHeroCategories,
  layoutHeroCategoryItems,
} from "@/lib/schema";

export async function seedLayoutHeader(db: Transaction, demo = false) {
  if (!demo) {
    const categories = productCategoriesData.filter((row) => [1, 2, 3, 4, 9, 10].includes(row.id));
    await db.insert(layoutHeaderNavs).values(
      categories.map((row, index) => ({
        id: index + 1,
        name: row.name,
        sortNo: index + 1,
        href: "/category/" + row.id,
        translations: seedTranslations("product_categories", { name: row.name }),
      })),
    );
    return;
  }
  await db.insert(layoutHeaderNavs).values(
    layoutHeaderNavsData.map((row) => ({
      ...row,
      sortNo: row.id,
      translations: seedTranslations("layout_header_navs", { name: row.name }),
    })),
  );
  await db.insert(layoutHeaderNavItems).values(layoutHeaderNavItemsData);
}

export async function seedLayoutHeroCategories(db: Transaction) {
  await db.insert(layoutHeroCategories).values(
    layoutHeroCategoriesData.map((row) => ({
      ...row,
      sortNo: row.id,
      translations: seedTranslations("layout_hero_categories", { name: row.name }),
    })),
  );
  await db.insert(layoutHeroCategoryItems).values(layoutHeroCategoryItemsData);
}

export async function seedLayoutBricks(db: Transaction) {
  await db.insert(layoutBricks).values(
    layoutBricksData.map((row) => ({
      ...row,
      sortNo: row.id,
      translations: seedTranslations("layout_bricks", { name: row.name }),
    })),
  );
  await db.insert(layoutBrickTabs).values(
    layoutBrickTabsData.map((row) => ({
      ...row,
      name: row.name ?? "热门",
      sortNo: row.id,
      translations: seedTranslations("layout_brick_tabs", { name: row.name ?? "热门" }),
    })),
  );
  await db.insert(layoutBrickTabItems).values(layoutBrickTabItemsData);
}
