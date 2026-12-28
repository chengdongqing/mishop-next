import type { Transaction } from "@/infrastructure/database";
import {
  layoutBricksData,
  layoutBrickTabItemsData,
  layoutBrickTabsData,
  layoutHeaderNavItemsData,
  layoutHeaderNavsData,
  layoutHeroCategoriesData,
  layoutHeroCategoryItemsData,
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

export async function seedLayoutHeader(db: Transaction) {
  await db
    .insert(layoutHeaderNavs)
    .values(layoutHeaderNavsData.map((row) => ({ ...row, sortNo: row.id })));
  await db.insert(layoutHeaderNavItems).values(layoutHeaderNavItemsData);
}

export async function seedLayoutHeroCategories(db: Transaction) {
  await db
    .insert(layoutHeroCategories)
    .values(layoutHeroCategoriesData.map((row) => ({ ...row, sortNo: row.id })));
  await db.insert(layoutHeroCategoryItems).values(layoutHeroCategoryItemsData);
}

export async function seedLayoutBricks(db: Transaction) {
  await db.insert(layoutBricks).values(layoutBricksData.map((row) => ({ ...row, sortNo: row.id })));
  await db
    .insert(layoutBrickTabs)
    .values(layoutBrickTabsData.map((row) => ({ ...row, sortNo: row.id })));
  await db.insert(layoutBrickTabItems).values(layoutBrickTabItemsData);
}
