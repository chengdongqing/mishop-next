import { z } from "zod";
import { BannerType, TargetType } from "@/enums/banner";
import { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";
import {
  adminReaders,
  banners,
  videos,
  contentEditEvents,
  layoutBricks,
  layoutQuickLinks,
  layoutBrickTabs,
  layoutBrickTabItems,
  layoutHeaderNavs,
  layoutHeaderNavItems,
  layoutHeroCategories,
  layoutHeroCategoryItems,
  products,
  productCategories,
  productLabels,
} from "@/lib/schema";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { requireCatalogReader } from "./catalog";
import { eq, inArray } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { Result } from "@/lib/result";

async function requireContent(callback: string) {
  const reader = await requireCatalogReader(callback);
  if (!reader.canManageContent) forbidden();
}
export async function readHomeContent() {
  await requireContent("/admin/home");
  const db = getDatabase();
  const [
    ads,
    quickLinks,
    navs,
    navItems,
    hero,
    heroItems,
    bricks,
    tabs,
    tabItems,
    productOptions,
    categoryOptions,
    labelOptions,
  ] = await Promise.all([
    db.select().from(banners).orderBy(banners.type, banners.sortNo, banners.id),
    db.select().from(layoutQuickLinks).orderBy(layoutQuickLinks.sortNo, layoutQuickLinks.id),
    db.select().from(layoutHeaderNavs).orderBy(layoutHeaderNavs.id),
    db.select().from(layoutHeaderNavItems).orderBy(layoutHeaderNavItems.id),
    db.select().from(layoutHeroCategories).orderBy(layoutHeroCategories.id),
    db.select().from(layoutHeroCategoryItems).orderBy(layoutHeroCategoryItems.id),
    db.select().from(layoutBricks).orderBy(layoutBricks.id),
    db.select().from(layoutBrickTabs).orderBy(layoutBrickTabs.id),
    db.select().from(layoutBrickTabItems).orderBy(layoutBrickTabItems.id),
    db
      .select({ id: products.id, name: products.name, enabled: products.enabled })
      .from(products)
      .orderBy(products.name),
    db
      .select({ id: productCategories.id, name: productCategories.name })
      .from(productCategories)
      .orderBy(productCategories.name),
    db
      .select({ id: productLabels.id, name: productLabels.name })
      .from(productLabels)
      .orderBy(productLabels.name),
  ]);
  return {
    ads,
    quickLinks,
    navs,
    navItems,
    hero,
    heroItems,
    bricks,
    tabs,
    tabItems,
    productOptions,
    categoryOptions,
    labelOptions,
  };
}
export async function readAdminVideos() {
  if (!(await requireCatalogReader("/admin/videos")).canManageVideos) forbidden();
  return getDatabase().select().from(videos).orderBy(videos.sortNo, videos.id);
}
const id = z.number().int().positive().safe();
const basic = { id: id.optional() };
const name = z.string().trim().min(1).max(100);
const url = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => {
      if (
        s.startsWith("/") &&
        !s.startsWith("//") &&
        !s.includes(String.fromCharCode(92)) &&
        Array.from(s).every((c) => c.charCodeAt(0) > 31)
      )
        return true;
      try {
        return new URL(s).protocol === "https:";
      } catch {
        return false;
      }
    }, "仅允许站内路径或 HTTPS 链接");
const ids = z
  .array(id)
  .max(24)
  .refine((values) => new Set(values).size === values.length);
const operation = z.discriminatedUnion("kind", [
  z.object({
    ...basic,
    kind: z.literal("banner"),
    type: z.enum(BannerType),
    src: url(200),
    href: url(2000),
    target: z.enum(TargetType),
    associatedId: id.nullable(),
    sortNo: z.number().int().min(0).max(99999),
    enabled: z.boolean(),
  }),
  z.object({
    ...basic,
    kind: z.literal("quickLink"),
    title: z.string().trim().min(1).max(60),
    icon: url(255),
    href: url(2000),
    target: z.enum(TargetType),
    sortNo: z.number().int().min(0).max(99999),
    enabled: z.boolean(),
  }),
  z.object({
    ...basic,
    kind: z.literal("video"),
    title: z.string().trim().min(1).max(255),
    videoUrl: url(200),
    coverUrl: url(200),
    description: z.string().max(2000),
    sortNo: z.number().int().min(0).max(99999),
    enabled: z.boolean(),
  }),
  z.object({
    ...basic,
    kind: z.literal("nav"),
    name,
    href: z.union([url(255), z.literal("")]),
    items: ids.max(6),
  }),
  z.object({
    ...basic,
    kind: z.literal("hero"),
    name,
    items: z
      .array(z.object({ type: z.enum(HeroType), id }))
      .max(24)
      .refine((values) => new Set(values.map((v) => v.type + ":" + v.id)).size === values.length),
  }),
  z.object({ ...basic, kind: z.literal("brick"), name }),
  z.object({
    ...basic,
    kind: z.literal("tab"),
    parentId: id,
    name,
    keyword: z.string().trim().max(100),
    items: ids.max(8),
  }),
]);
export async function saveContent(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const result = operation.safeParse(input);
  if (!result.success) return Result.fail("请核对内容字段、图片链接与关联商品");
  const d = result.data;
  try {
    return await getDatabase().transaction(async (tx) => {
      const [grant] = await tx
        .select({
          allowed:
            d.kind === "video" ? adminReaders.canManageVideos : adminReaders.canManageContent,
        })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有内容管理权限");
      const table =
        d.kind === "banner"
          ? banners
          : d.kind === "quickLink"
            ? layoutQuickLinks
            : d.kind === "video"
              ? videos
              : d.kind === "nav"
                ? layoutHeaderNavs
                : d.kind === "hero"
                  ? layoutHeroCategories
                  : d.kind === "brick"
                    ? layoutBricks
                    : layoutBrickTabs;
      const [existing] = d.id
        ? await tx.select().from(table).where(eq(table.id, d.id)).for("update")
        : [undefined];
      if (d.id && !existing) return Result.fail("内容已不存在，请刷新");
      let resourceId = d.id,
        before: unknown = existing ?? null;
      if (d.kind === "banner") {
        if (d.type === BannerType.HOME_BRICK) {
          if (
            !d.associatedId ||
            !(
              await tx
                .select({ id: layoutBricks.id })
                .from(layoutBricks)
                .where(eq(layoutBricks.id, d.associatedId))
                .limit(1)
            ).length
          )
            return Result.fail("楼层广告必须关联已有楼层");
        }
        const value = {
          type: d.type,
          src: d.src,
          href: d.href,
          target: d.target,
          associatedId: d.type === BannerType.HOME_BRICK ? d.associatedId : null,
          sortNo: d.sortNo,
          enabled: d.enabled,
        };
        if (resourceId) await tx.update(banners).set(value).where(eq(banners.id, resourceId));
        else
          [resourceId] = (await tx.insert(banners).values(value).$returningId()).map((r) => r.id);
      } else if (d.kind === "quickLink") {
        const value = {
          title: d.title,
          icon: d.icon,
          href: d.href,
          target: d.target,
          sortNo: d.sortNo,
          enabled: d.enabled,
        };
        if (resourceId)
          await tx.update(layoutQuickLinks).set(value).where(eq(layoutQuickLinks.id, resourceId));
        else
          [resourceId] = (await tx.insert(layoutQuickLinks).values(value).$returningId()).map(
            (r) => r.id,
          );
      } else if (d.kind === "video") {
        const value = {
          title: d.title,
          videoUrl: d.videoUrl,
          coverUrl: d.coverUrl,
          description: d.description,
          sortNo: d.sortNo,
          enabled: d.enabled,
        };
        if (resourceId) await tx.update(videos).set(value).where(eq(videos.id, resourceId));
        else [resourceId] = (await tx.insert(videos).values(value).$returningId()).map((r) => r.id);
      } else if (d.kind === "brick") {
        if (resourceId)
          await tx
            .update(layoutBricks)
            .set({ name: d.name })
            .where(eq(layoutBricks.id, resourceId));
        else
          [resourceId] = (
            await tx.insert(layoutBricks).values({ name: d.name }).$returningId()
          ).map((r) => r.id);
      } else if (d.kind === "nav" || d.kind === "tab") {
        if (d.items.length) {
          const matched = await tx
            .select({ id: products.id })
            .from(products)
            .where(inArray(products.id, d.items));
          if (matched.length !== d.items.length) return Result.fail("关联商品不存在");
        }
        if (d.kind === "nav") {
          if (resourceId) {
            before = {
              row: existing,
              items: await tx
                .select()
                .from(layoutHeaderNavItems)
                .where(eq(layoutHeaderNavItems.parentId, resourceId)),
            };
            await tx
              .update(layoutHeaderNavs)
              .set({ name: d.name, href: d.href || null })
              .where(eq(layoutHeaderNavs.id, resourceId));
            await tx
              .delete(layoutHeaderNavItems)
              .where(eq(layoutHeaderNavItems.parentId, resourceId));
          } else
            [resourceId] = (
              await tx
                .insert(layoutHeaderNavs)
                .values({ name: d.name, href: d.href || null })
                .$returningId()
            ).map((r) => r.id);
          if (d.items.length)
            await tx
              .insert(layoutHeaderNavItems)
              .values(d.items.map((productId) => ({ parentId: resourceId!, productId })));
        } else {
          if (
            !(
              await tx
                .select({ id: layoutBricks.id })
                .from(layoutBricks)
                .where(eq(layoutBricks.id, d.parentId))
                .limit(1)
            ).length
          )
            return Result.fail("楼层不存在");
          if (resourceId) {
            before = {
              row: existing,
              items: await tx
                .select()
                .from(layoutBrickTabItems)
                .where(eq(layoutBrickTabItems.parentId, resourceId)),
            };
            await tx
              .update(layoutBrickTabs)
              .set({ name: d.name, keyword: d.keyword || null, parentId: d.parentId })
              .where(eq(layoutBrickTabs.id, resourceId));
            await tx
              .delete(layoutBrickTabItems)
              .where(eq(layoutBrickTabItems.parentId, resourceId));
          } else
            [resourceId] = (
              await tx
                .insert(layoutBrickTabs)
                .values({ name: d.name, keyword: d.keyword || null, parentId: d.parentId })
                .$returningId()
            ).map((r) => r.id);
          if (d.items.length)
            await tx
              .insert(layoutBrickTabItems)
              .values(d.items.map((productId) => ({ parentId: resourceId!, productId })));
        }
      } else {
        for (const item of d.items) {
          const source =
            item.type === HeroType.PRODUCT
              ? products
              : item.type === HeroType.CATEGORY
                ? productCategories
                : productLabels;
          if (
            !(
              await tx.select({ id: source.id }).from(source).where(eq(source.id, item.id)).limit(1)
            ).length
          )
            return Result.fail("关联商品、分类或标签不存在");
        }
        if (resourceId) {
          before = {
            row: existing,
            items: await tx
              .select()
              .from(layoutHeroCategoryItems)
              .where(eq(layoutHeroCategoryItems.parentId, resourceId)),
          };
          await tx
            .update(layoutHeroCategories)
            .set({ name: d.name })
            .where(eq(layoutHeroCategories.id, resourceId));
          await tx
            .delete(layoutHeroCategoryItems)
            .where(eq(layoutHeroCategoryItems.parentId, resourceId));
        } else
          [resourceId] = (
            await tx.insert(layoutHeroCategories).values({ name: d.name }).$returningId()
          ).map((r) => r.id);
        if (d.items.length)
          await tx.insert(layoutHeroCategoryItems).values(
            d.items.map((item) => ({
              parentId: resourceId!,
              type: item.type,
              associatedId: item.id,
            })),
          );
      }
      if (!resourceId) throw Error("未生成内容编号");
      await tx
        .insert(contentEditEvents)
        .values({ actorId, resource: d.kind, resourceId, beforeData: before, afterData: d });
      return Result.ok<void>();
    });
  } catch {
    return Result.fail("保存失败，请核对名称是否重复或链接长度是否符合要求");
  }
}
