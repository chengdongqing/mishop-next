"use server";

import { localizeDefaultLayoutName } from "@/i18n/shop/default-layout";
import { floorDestination, availability } from "@/modules/products/discovery";
import { BannerType } from "@/enums/banner";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { getDatabase } from "@/infrastructure/database";
import {
  banners,
  layoutBricks,
  layoutQuickLinks,
  layoutBrickTabs,
  layoutBrickTabItems,
  layoutHeaderNavItems,
  layoutHeaderNavs,
  layoutHeroCategories,
  layoutHeroCategoryItems,
  productCategories,
  productSkus,
  productLabels,
  products,
} from "@/lib/schema";
import { LayoutBrick, LayoutHeaderNav, LayoutHeroCategory } from "@/types/layout";
import { and, eq, inArray, sql } from "drizzle-orm";

const card = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  pictureUrl: products.pictureUrl,
  price: products.price,
  hasMultipleSkus: products.hasMultipleSkus,
};

export async function findHeaderNavs(locale?: string): Promise<LayoutHeaderNav[]> {
  const db = getDatabase();
  const navs = await db.select().from(layoutHeaderNavs).orderBy(layoutHeaderNavs.id).limit(9);
  const ids = navs.filter((nav) => !nav.href).map((nav) => nav.id);
  const rows = ids.length
    ? await db
        .select({ parent: layoutHeaderNavItems.parentId, product: card })
        .from(layoutHeaderNavItems)
        .innerJoin(products, eq(layoutHeaderNavItems.productId, products.id))
        .where(and(inArray(layoutHeaderNavItems.parentId, ids), eq(products.enabled, true)))
        .orderBy(layoutHeaderNavItems.id)
    : [];
  const groups = Map.groupBy(rows, (row) => row.parent);
  return navs.map(({ id, name, href }) => ({
    id,
    name: localizeDefaultLayoutName("header", id, name, locale),
    href: href ?? undefined,
    children: (groups.get(id) ?? []).slice(0, 6).map((row) => row.product),
  }));
}

export async function findHeroCategories(locale?: string): Promise<LayoutHeroCategory[]> {
  const categories = await getDatabase()
    .select()
    .from(layoutHeroCategories)
    .orderBy(layoutHeroCategories.id)
    .limit(10);
  if (!categories.length) return [];

  const items = await getDatabase()
    .select({
      id: layoutHeroCategoryItems.id,
      parent: layoutHeroCategoryItems.parentId,

      type: layoutHeroCategoryItems.type,
      associatedId: layoutHeroCategoryItems.associatedId,
      name1: productLabels.name,
      pictureUrl1: productLabels.pictureUrl,
      name2: productCategories.name,
      pictureUrl2: productCategories.pictureUrl,
      name3: products.name,
      pictureUrl3: products.pictureUrl,
      categoryId1: productLabels.categoryId,
      categoryId2: productCategories.parentId,
    })
    .from(layoutHeroCategoryItems)
    .leftJoin(
      productLabels,
      and(
        eq(layoutHeroCategoryItems.type, LayoutHeroCategoryItemType.LABEL),
        eq(layoutHeroCategoryItems.associatedId, productLabels.id),
      ),
    )
    .leftJoin(
      productCategories,
      eq(
        productCategories.id,
        sql`case when ${layoutHeroCategoryItems.type} = ${LayoutHeroCategoryItemType.CATEGORY} then ${layoutHeroCategoryItems.associatedId} else ${productLabels.categoryId} end`,
      ),
    )
    .leftJoin(
      products,
      and(
        eq(layoutHeroCategoryItems.type, LayoutHeroCategoryItemType.PRODUCT),
        eq(layoutHeroCategoryItems.associatedId, products.id),
        eq(products.enabled, true),
      ),
    )
    .where(
      inArray(
        layoutHeroCategoryItems.parentId,
        categories.map((c) => c.id),
      ),
    )
    .orderBy(layoutHeroCategoryItems.id);
  const groups = Map.groupBy(items, (item) => item.parent);
  return categories.map(({ id, name }) => ({
    id,
    name: localizeDefaultLayoutName("hero", id, name, locale),
    children: (groups.get(id) ?? [])
      .flatMap((item) => {
        const label = item.type === LayoutHeroCategoryItemType.LABEL;
        const category = item.type === LayoutHeroCategoryItemType.CATEGORY;
        const title = label ? item.name1 : category ? item.name2 : item.name3;
        const pictureUrl = label
          ? item.pictureUrl1
          : category
            ? item.pictureUrl2
            : item.pictureUrl3;
        if (!title || !pictureUrl) return [];
        return [
          {
            id: item.id,
            type: item.type,
            associatedId: item.associatedId,
            name: category
              ? localizeDefaultLayoutName("category", item.associatedId, title, locale)
              : title,
            pictureUrl,
            categoryId: label ? item.categoryId1 : category ? item.categoryId2 : null,
            parentCategoryId: label ? item.categoryId2 : null,
          },
        ];
      })
      .slice(0, 24),
  }));
}

export async function findBricks(locale?: string): Promise<LayoutBrick[]> {
  const db = getDatabase();
  const bricks = await db.select().from(layoutBricks).orderBy(layoutBricks.id).limit(10);
  if (!bricks.length) return [];
  const ids = bricks.map((brick) => brick.id);
  const [promotions, rows] = await Promise.all([
    db
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.type, BannerType.HOME_BRICK),
          eq(banners.enabled, true),
          inArray(banners.associatedId, ids),
        ),
      )
      .orderBy(banners.sortNo, banners.id),
    db
      .select({
        parent: layoutBrickTabs.parentId,
        id: layoutBrickTabs.id,
        name: layoutBrickTabs.name,
        keyword: layoutBrickTabs.keyword,
        categoryId: productCategories.id,
        parentId: productCategories.parentId,
        maxStock: sql<
          number | null
        >`(select max(${productSkus.stocks}) from ${productSkus} where ${productSkus.productId}=${products.id})`,
        product: {
          ...card,
          description: products.description,
          originalPrice: products.originalPrice,
        },
      })
      .from(layoutBrickTabs)
      .innerJoin(layoutBrickTabItems, eq(layoutBrickTabItems.parentId, layoutBrickTabs.id))
      .innerJoin(products, eq(products.id, layoutBrickTabItems.productId))
      .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
      .where(and(inArray(layoutBrickTabs.parentId, ids), eq(products.enabled, true)))
      .orderBy(layoutBrickTabs.id, layoutBrickTabItems.id),
  ]);
  const ads = Map.groupBy(promotions, (p) => p.associatedId);
  const groups = Map.groupBy(rows, (row) => row.parent);
  return bricks.map(({ id, name }) => {
    const tabs = Map.groupBy(groups.get(id) ?? [], (row) => row.id);
    return {
      id,
      name: localizeDefaultLayoutName("brick", id, name, locale),
      promotions: (ads.get(id) ?? []).slice(0, 2),
      children: Array.from(tabs.values())
        .slice(0, 4)
        .map((items) => ({
          id: items[0].id,
          name: localizeDefaultLayoutName("tab", items[0].id, items[0].name, locale),
          keyword: items[0].keyword ?? name,
          href: floorDestination(
            items.map((row) => ({ id: row.categoryId, parentId: row.parentId })),
            items[0].keyword ?? name,
          ),
          children: items
            .slice(0, 8)
            .map((item) => ({ ...item.product, availability: availability(item.maxStock) })),
        })),
    };
  });
}

export async function findQuickLinks() {
  return getDatabase()
    .select({
      id: layoutQuickLinks.id,
      title: layoutQuickLinks.title,
      icon: layoutQuickLinks.icon,
      href: layoutQuickLinks.href,
      target: layoutQuickLinks.target,
    })
    .from(layoutQuickLinks)
    .where(eq(layoutQuickLinks.enabled, true))
    .orderBy(layoutQuickLinks.sortNo, layoutQuickLinks.id)
    .limit(6);
}
