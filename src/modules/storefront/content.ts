import "server-only";

import { localizedContent, type LocalizedContentTranslations } from "@/i18n/localized-content";
import { PUBLIC_TAGS, publicData } from "@/modules/storefront/public-cache";
import { floorDestination, availability } from "@/modules/products/discovery";
import { BannerType } from "@/enums/banner";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { hasHomeLayoutOrder, homeLayoutOrder } from "@/modules/storefront/layout-order";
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
  videos,
} from "@/lib/schema";
import { LayoutBrick, LayoutHeaderNav, LayoutHeroCategory } from "@/types/layout";
import { and, eq, inArray, sql } from "drizzle-orm";

function localizedNullable(
  base: string,
  translations: LocalizedContentTranslations | null | undefined,
  field: string,
  locale: string,
): string;
function localizedNullable(
  base: string | null,
  translations: LocalizedContentTranslations | null | undefined,
  field: string,
  locale: string,
): string | null;
function localizedNullable(
  base: string | null,
  translations: LocalizedContentTranslations | null | undefined,
  field: string,
  locale: string,
) {
  const value = localizedContent(base, translations, field, locale);
  return base === null && !value ? null : value;
}
const bannerPublicFields = {
  id: banners.id,
  src: banners.src,
  href: banners.href,
  target: banners.target,
  associatedId: banners.associatedId,
};

const card = {
  id: products.id,
  name: products.name,
  translations: products.translations,
  slug: products.slug,
  pictureUrl: products.pictureUrl,
  price: products.price,
  hasMultipleSkus: products.hasMultipleSkus,
};

/** Public layout relationships are cached; product visibility and commerce fields are not. */
async function headerConfig() {
  const ordered = await hasHomeLayoutOrder();
  const db = getDatabase();
  const navs = await db
    .select({
      id: layoutHeaderNavs.id,
      name: layoutHeaderNavs.name,
      href: layoutHeaderNavs.href,
      translations: layoutHeaderNavs.translations,
    })
    .from(layoutHeaderNavs)
    .orderBy(homeLayoutOrder(layoutHeaderNavs, ordered), layoutHeaderNavs.id)
    .limit(9);
  const ids = navs.filter((nav) => !nav.href).map((nav) => nav.id);
  const rows = ids.length
    ? await db
        .select({
          parent: layoutHeaderNavItems.parentId,
          productId: layoutHeaderNavItems.productId,
        })
        .from(layoutHeaderNavItems)
        .where(inArray(layoutHeaderNavItems.parentId, ids))
        .orderBy(layoutHeaderNavItems.id)
    : [];
  return { navs, rows };
}

async function liveCards(ids: number[]) {
  if (!ids.length) return [];
  return getDatabase()
    .select(card)
    .from(products)
    .where(and(inArray(products.id, [...new Set(ids)]), eq(products.enabled, true)));
}

export async function findHeaderNavs(
  locale = "zh-CN",
  policy: "tagged" | "on-demand" = "tagged",
): Promise<LayoutHeaderNav[]> {
  const { navs, rows } = await (policy === "on-demand"
    ? headerConfig()
    : publicData(["header"], [PUBLIC_TAGS.header], headerConfig));
  const cards = new Map(
    (await liveCards(rows.map((row) => row.productId))).map((row) => [row.id, row]),
  );
  const groups = Map.groupBy(rows, (row) => row.parent);
  return navs.map(({ id, name, href, translations }) => ({
    id,
    name: localizedContent(name, translations, "name", locale),
    href: href ?? undefined,
    children: (groups.get(id) ?? [])
      .flatMap((row) => {
        const product = cards.get(row.productId);
        if (!product) return [];
        const { translations, ...fields } = product;
        return [{ ...fields, name: localizedContent(fields.name, translations, "name", locale) }];
      })
      .slice(0, 6),
  }));
}

async function heroConfig() {
  const ordered = await hasHomeLayoutOrder();
  const categories = await getDatabase()
    .select({
      id: layoutHeroCategories.id,
      name: layoutHeroCategories.name,
      translations: layoutHeroCategories.translations,
    })
    .from(layoutHeroCategories)
    .orderBy(homeLayoutOrder(layoutHeroCategories, ordered), layoutHeroCategories.id)
    .limit(10);
  if (!categories.length) return { categories, items: [] };

  const items = await getDatabase()
    .select({
      id: layoutHeroCategoryItems.id,
      parent: layoutHeroCategoryItems.parentId,

      type: layoutHeroCategoryItems.type,
      associatedId: layoutHeroCategoryItems.associatedId,
      name1: productLabels.name,
      translations1: productLabels.translations,
      pictureUrl1: productLabels.pictureUrl,
      name2: productCategories.name,
      translations2: productCategories.translations,
      pictureUrl2: productCategories.pictureUrl,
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
    .where(
      inArray(
        layoutHeroCategoryItems.parentId,
        categories.map((c) => c.id),
      ),
    )
    .orderBy(layoutHeroCategoryItems.id);
  return { categories, items };
}
export async function findHeroCategories(locale = "zh-CN"): Promise<LayoutHeroCategory[]> {
  const { categories, items } = await publicData(["hero"], [PUBLIC_TAGS.hero], heroConfig);
  const productIds = items
    .filter((item) => item.type === LayoutHeroCategoryItemType.PRODUCT)
    .map((item) => item.associatedId);
  const cards = new Map((await liveCards(productIds)).map((row) => [row.id, row]));
  const groups = Map.groupBy(items, (item) => item.parent);
  return categories.map(({ id, name, translations }) => ({
    id,
    name: localizedContent(name, translations, "name", locale),
    children: (groups.get(id) ?? [])
      .flatMap((item) => {
        const label = item.type === LayoutHeroCategoryItemType.LABEL;
        const category = item.type === LayoutHeroCategoryItemType.CATEGORY;
        const product = cards.get(item.associatedId);
        const title = localizedContent(
          label ? item.name1 : category ? item.name2 : product?.name,
          label ? item.translations1 : category ? item.translations2 : product?.translations,
          "name",
          locale,
        );
        const pictureUrl = label
          ? item.pictureUrl1
          : category
            ? item.pictureUrl2
            : product?.pictureUrl;
        if (!title || !pictureUrl) return [];
        return [
          {
            id: item.id,
            type: item.type,
            associatedId: item.associatedId,
            name: title,
            pictureUrl,
            categoryId: label ? item.categoryId1 : category ? item.categoryId2 : null,
            parentCategoryId: label ? item.categoryId2 : null,
          },
        ];
      })
      .slice(0, 24),
  }));
}

async function brickConfig() {
  const ordered = await hasHomeLayoutOrder();
  const db = getDatabase();
  const bricks = await db
    .select({
      id: layoutBricks.id,
      name: layoutBricks.name,
      translations: layoutBricks.translations,
    })
    .from(layoutBricks)
    .orderBy(homeLayoutOrder(layoutBricks, ordered), layoutBricks.id)
    .limit(10);
  if (!bricks.length) return { bricks, promotions: [], relations: [] };
  const ids = bricks.map((b) => b.id);
  const [promotions, relations] = await Promise.all([
    db
      .select(bannerPublicFields)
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
        translations: layoutBrickTabs.translations,
        keyword: layoutBrickTabs.keyword,
        productId: layoutBrickTabItems.productId,
      })
      .from(layoutBrickTabs)
      .innerJoin(layoutBrickTabItems, eq(layoutBrickTabs.id, layoutBrickTabItems.parentId))
      .where(inArray(layoutBrickTabs.parentId, ids))
      .orderBy(
        homeLayoutOrder(layoutBrickTabs, ordered),
        layoutBrickTabs.id,
        layoutBrickTabItems.id,
      ),
  ]);
  return { bricks, promotions, relations };
}

export async function findBricks(locale = "zh-CN"): Promise<LayoutBrick[]> {
  const { bricks, promotions, relations } = await publicData(
    ["bricks"],
    [PUBLIC_TAGS.bricks, PUBLIC_TAGS.banners],
    brickConfig,
  );
  const ids = [...new Set(relations.map((row) => row.productId))];
  const current = ids.length
    ? await getDatabase()
        .select({
          categoryId: productCategories.id,
          parentId: productCategories.parentId,
          maxStock: sql<
            number | null
          >`(select max(${productSkus.stocks}) from ${productSkus} where ${productSkus.productId}=${products.id} and ${productSkus.deletedAt} is null)`,
          product: {
            ...card,
            description: products.description,
            originalPrice: products.originalPrice,
          },
        })
        .from(products)
        .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
        .where(and(eq(products.enabled, true), inArray(products.id, ids)))
    : [];
  const live = new Map(current.map((row) => [row.product.id, row]));
  const rows = relations.flatMap((relation) => {
    const item = live.get(relation.productId);
    return item ? [{ ...relation, ...item }] : [];
  });
  const ads = Map.groupBy(promotions, (p) => p.associatedId);
  const groups = Map.groupBy(rows, (row) => row.parent);
  return bricks.map(({ id, name, translations }) => {
    const tabs = Map.groupBy(groups.get(id) ?? [], (row) => row.id);
    return {
      id,
      name: localizedContent(name, translations, "name", locale),
      promotions: (ads.get(id) ?? []).slice(0, 2),
      children: Array.from(tabs.values())
        .slice(0, 4)
        .map((items) => ({
          id: items[0].id,
          name: localizedNullable(items[0].name, items[0].translations, "name", locale),
          keyword: items[0].keyword ?? name,
          href: floorDestination(
            items.map((row) => ({ id: row.categoryId, parentId: row.parentId })),
            items[0].keyword ?? name,
          ),
          children: items.slice(0, 8).map((item) => {
            const { translations, ...fields } = item.product;
            return {
              ...fields,
              name: localizedContent(fields.name, translations, "name", locale),
              description: localizedNullable(
                fields.description,
                translations,
                "description",
                locale,
              ),
              availability: availability(item.maxStock),
            };
          }),
        })),
    };
  });
}

export async function findQuickLinks(locale = "zh-CN") {
  const rows = await publicData(["quick-links"], [PUBLIC_TAGS.quickLinks], async () =>
    getDatabase()
      .select({
        id: layoutQuickLinks.id,
        title: layoutQuickLinks.title,
        translations: layoutQuickLinks.translations,
        icon: layoutQuickLinks.icon,
        href: layoutQuickLinks.href,
        target: layoutQuickLinks.target,
      })
      .from(layoutQuickLinks)
      .where(eq(layoutQuickLinks.enabled, true))
      .orderBy(layoutQuickLinks.sortNo, layoutQuickLinks.id)
      .limit(6),
  );
  return rows.map(({ translations, ...row }) => ({
    ...row,
    title: localizedContent(row.title, translations, "title", locale),
  }));
}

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

export async function findVideos(limit?: number, locale = "zh-CN") {
  const rows = await publicData(["videos", String(limit ?? -1)], [PUBLIC_TAGS.videos], async () => {
    return getDatabase()
      .select({
        id: videos.id,
        title: videos.title,
        translations: videos.translations,
        videoUrl: videos.videoUrl,
        coverUrl: videos.coverUrl,
        description: videos.description,
      })
      .from(videos)
      .where(eq(videos.enabled, true))
      .limit(limit ?? -1)
      .orderBy(videos.sortNo, videos.id);
  });
  return rows.map(({ translations, ...row }) => ({
    ...row,
    title: localizedContent(row.title, translations, "title", locale),
    description: localizedNullable(row.description, translations, "description", locale),
  }));
}
