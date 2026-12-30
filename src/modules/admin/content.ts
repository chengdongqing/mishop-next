import {
  rankProductIds,
  rankedProductFilter,
  rankedProductOrder,
} from "@/modules/products/admin-search";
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
import { hasHomeLayoutOrder, homeLayoutOrder } from "@/modules/storefront/layout-order";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { requireCatalogReader } from "./catalog";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { Result } from "@/lib/result";
import { saveFloorDraft } from "./floor-draft-save";
import { saveNavigationDraft } from "./navigation-draft-save";
import { saveHeroDraft } from "./hero-draft-save";
import { translationSchema, equalTranslations } from "./content-translations";

async function requireContent(callback: string) {
  const reader = await requireCatalogReader(callback);
  if (!reader.canManageContent) forbidden();
}
export async function readHomeContent(includeProductOptions = true) {
  await requireContent("/admin/home");
  const db = getDatabase();
  const ordered = await hasHomeLayoutOrder();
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
    categoryOptions,
    labelOptions,
  ] = await Promise.all([
    db.select().from(banners).orderBy(banners.sortNo, banners.id),
    db.select().from(layoutQuickLinks).orderBy(layoutQuickLinks.sortNo, layoutQuickLinks.id),
    db
      .select()
      .from(layoutHeaderNavs)
      .orderBy(homeLayoutOrder(layoutHeaderNavs, ordered), layoutHeaderNavs.id),
    db.select().from(layoutHeaderNavItems).orderBy(layoutHeaderNavItems.id),
    db
      .select()
      .from(layoutHeroCategories)
      .orderBy(homeLayoutOrder(layoutHeroCategories, ordered), layoutHeroCategories.id),
    db.select().from(layoutHeroCategoryItems).orderBy(layoutHeroCategoryItems.id),
    db.select().from(layoutBricks).orderBy(homeLayoutOrder(layoutBricks, ordered), layoutBricks.id),
    db
      .select()
      .from(layoutBrickTabs)
      .orderBy(homeLayoutOrder(layoutBrickTabs, ordered), layoutBrickTabs.id),
    db.select().from(layoutBrickTabItems).orderBy(layoutBrickTabItems.id),
    db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        parentId: productCategories.parentId,
        pictureUrl: productCategories.pictureUrl,
      })
      .from(productCategories)
      .orderBy(productCategories.parentId, productCategories.sortNo, productCategories.id),
    db
      .select({
        id: productLabels.id,
        name: productLabels.name,
        parentId: productLabels.categoryId,
        pictureUrl: productLabels.pictureUrl,
      })
      .from(productLabels)
      .orderBy(productLabels.name),
  ]);
  const relatedIds = [
    ...new Set([
      ...navItems.map((row) => row.productId),
      ...heroItems.filter((row) => row.type === HeroType.PRODUCT).map((row) => row.associatedId),
      ...tabItems.map((row) => row.productId),
    ]),
  ];
  const productOptions =
    includeProductOptions && relatedIds.length
      ? await db
          .select({
            id: products.id,
            name: products.name,
            enabled: products.enabled,
            pictureUrl: products.pictureUrl,
            price: products.price,
            originalPrice: products.originalPrice,
            description: products.description,
          })
          .from(products)
          .where(inArray(products.id, relatedIds))
      : [];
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
export async function searchHomeProducts(raw: unknown, publishedOnly = false) {
  await requireContent("/admin/home");
  const parsed = z.string().trim().max(100).safeParse(raw);
  if (!parsed.success || !parsed.data) return [];
  const db = getDatabase();
  const ranked = await rankProductIds(db, parsed.data, publishedOnly ? "public" : "admin");
  return db
    .select({
      id: products.id,
      name: products.name,
      pictureUrl: products.pictureUrl,
      price: products.price,
      originalPrice: products.originalPrice,
      description: products.description,
    })
    .from(products)
    .where(
      and(
        publishedOnly ? eq(products.enabled, true) : undefined,
        rankedProductFilter(products.id, ranked),
      ),
    )
    .orderBy(rankedProductOrder(products.id, ranked) ?? products.name, products.id)
    .limit(30);
}
export async function searchBannerProducts(raw: unknown) {
  return (await searchHomeProducts(raw, true)).map((p) => ({
    value: "/products/" + p.id,
    label: p.name,
  }));
}
export async function readAdminVideos() {
  if (!(await requireCatalogReader("/admin/videos")).canManageVideos) forbidden();
  return getDatabase().select().from(videos).orderBy(videos.sortNo, videos.id);
}
const id = z.number().int().positive().safe();
const basic = { id: id.optional() };
const name = z.string().trim().min(1).max(100);
const nameTranslations = translationSchema(["name"] as const, { name: 100 });
const titleTranslations = translationSchema(["title"] as const, { title: 60 });
const videoTranslations = translationSchema(["title", "description"] as const, {
  title: 255,
  description: 2000,
});
const expectedLocalizedBase = z
  .object({
    name: z.string().optional(),
    title: z.string().optional(),
    description: z.string().optional(),
  })
  .optional();
const namedTranslationFields = {
  expectedLocalizedBase,
  translations: nameTranslations,
  expectedTranslations: nameTranslations,
};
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
const videoEdit = z.object({
  ...basic,
  kind: z.literal("video"),
  title: z.string().trim().min(1).max(255),
  translations: videoTranslations,
  expectedTranslations: videoTranslations,
  expectedLocalizedBase,
  videoUrl: url(200),
  coverUrl: url(200),
  description: z.string().max(2000),
  enabled: z.boolean().optional(),
});
const videoCommand = z.discriminatedUnion("action", [
  z.object({
    kind: z.literal("video"),
    action: z.enum(["toggle", "delete"]),
    id,
    expected: z.object({
      title: z.string(),
      translations: videoTranslations,
      videoUrl: z.string(),
      coverUrl: z.string(),
      description: z.string().nullable(),
      enabled: z.boolean(),
      sortNo: z.number().int(),
    }),
  }),
  z.object({
    kind: z.literal("video"),
    action: z.literal("reorder"),
    before: z.array(id).min(2),
    after: z.array(id).min(2),
  }),
]);
const bannerCommand = z.discriminatedUnion("action", [
  z.object({ kind: z.literal("banner"), action: z.literal("toggle"), id, expected: z.any() }),
  z.object({ kind: z.literal("banner"), action: z.literal("delete"), id, expected: z.any() }),
  z.object({
    kind: z.literal("banner"),
    action: z.literal("reorder"),
    before: z.array(id),
    after: z.array(id),
  }),
]);
const navDelete = z.object({
  kind: z.literal("nav"),
  action: z.literal("delete"),
  id,
  expected: z.object({
    name: z.string(),
    translations: nameTranslations,
    href: z.string().nullable(),
    items: ids.max(6),
  }),
});
async function deleteNav(tx: Transaction, actorId: number, command: z.infer<typeof navDelete>) {
  const [row] = await tx
    .select({
      id: layoutHeaderNavs.id,
      name: layoutHeaderNavs.name,
      translations: layoutHeaderNavs.translations,
      href: layoutHeaderNavs.href,
    })
    .from(layoutHeaderNavs)
    .where(eq(layoutHeaderNavs.id, command.id))
    .for("update");
  const items = await tx
    .select({ productId: layoutHeaderNavItems.productId })
    .from(layoutHeaderNavItems)
    .where(eq(layoutHeaderNavItems.parentId, command.id))
    .orderBy(layoutHeaderNavItems.id)
    .for("update");
  if (
    !row ||
    row.name !== command.expected.name ||
    (command.expected.translations !== undefined &&
      !equalTranslations(row.translations, command.expected.translations)) ||
    row.href !== command.expected.href ||
    JSON.stringify(items.map((item) => item.productId)) !== JSON.stringify(command.expected.items)
  )
    return Result.fail("内容已变更，请刷新");
  await tx.delete(layoutHeaderNavItems).where(eq(layoutHeaderNavItems.parentId, row.id));
  await tx.delete(layoutHeaderNavs).where(eq(layoutHeaderNavs.id, row.id));
  await tx.insert(contentEditEvents).values({
    actorId,
    resource: "nav",
    resourceId: row.id,
    beforeData: { row, items },
    afterData: { action: "delete" },
  });
  return Result.ok<void>();
}
const quickLinkCommand = z.object({
  kind: z.literal("quickLink"),
  action: z.enum(["toggle", "delete"]),
  id,
  expected: z.object({
    title: z.string(),
    translations: titleTranslations,
    icon: z.string(),
    href: z.string(),
    target: z.enum(TargetType),
    sortNo: z.number(),
    enabled: z.boolean(),
  }),
});
async function changeQuickLink(
  tx: Transaction,
  actorId: number,
  command: z.infer<typeof quickLinkCommand>,
) {
  const [row] = await tx
    .select()
    .from(layoutQuickLinks)
    .where(eq(layoutQuickLinks.id, command.id))
    .for("update");
  if (
    !row ||
    (command.expected.translations !== undefined &&
      !equalTranslations(row.translations, command.expected.translations)) ||
    (["title", "icon", "href", "target", "sortNo", "enabled"] as const).some(
      (key) => row[key] !== command.expected[key],
    )
  )
    return Result.fail("内容已变更，请刷新");
  if (command.action === "delete")
    await tx.delete(layoutQuickLinks).where(eq(layoutQuickLinks.id, row.id));
  else
    await tx
      .update(layoutQuickLinks)
      .set({ enabled: !row.enabled })
      .where(eq(layoutQuickLinks.id, row.id));
  await tx.insert(contentEditEvents).values({
    actorId,
    resource: "quickLink",
    resourceId: row.id,
    beforeData: row,
    afterData: command.action === "delete" ? { action: "delete" } : { enabled: !row.enabled },
  });
  return Result.ok<void>();
}
const layoutOrder = z.object({
  kind: z.literal("layoutOrder"),
  resource: z.enum(["nav", "hero", "brick", "tab", "quickLink"]),
  action: z.literal("reorder"),
  before: z.array(id),
  after: z.array(id),
});
async function reorderLayout(
  tx: Transaction,
  actorId: number,
  command: z.infer<typeof layoutOrder>,
) {
  const tables = {
    nav: layoutHeaderNavs,
    hero: layoutHeroCategories,
    brick: layoutBricks,
    tab: layoutBrickTabs,
    quickLink: layoutQuickLinks,
  };
  const table = tables[command.resource];
  if (command.resource !== "quickLink" && !(await hasHomeLayoutOrder()))
    return Result.fail("首页排序需要先更新数据库结构");
  const sortNo = homeLayoutOrder(table, true);
  const rows = await tx
    .select({
      id: table.id,
      sortNo,
      parentId: command.resource === "tab" ? layoutBrickTabs.parentId : sql<number | null>`null`,
    })
    .from(table)
    .orderBy(sortNo, table.id)
    .for("update");
  const positions = new Map(command.after.map((value, index) => [value, index]));
  if (
    command.before.length !== rows.length ||
    command.after.length !== rows.length ||
    positions.size !== rows.length ||
    rows.some(
      (row, i) =>
        row.id !== command.before[i] ||
        !positions.has(row.id) ||
        (command.resource === "tab" &&
          rows.find((other) => other.id === command.after[i])?.parentId !== row.parentId),
    )
  )
    return Result.fail("内容已变更，请刷新");
  const tied = rows.some((row, i) => i > 0 && rows[i - 1].sortNo === row.sortNo);
  if (!tied) rows.forEach((row, i) => positions.set(command.after[i], row.sortNo));
  const changed = rows.filter((row) => row.sortNo !== positions.get(row.id));
  for (const row of changed)
    await tx.execute(
      sql`update ${table} set sort_no = ${positions.get(row.id)!} where ${table.id} = ${row.id}`,
    );
  if (changed.length)
    await tx.insert(contentEditEvents).values(
      changed.map((row) => ({
        actorId,
        resource: command.resource,
        resourceId: row.id,
        beforeData: { sortNo: row.sortNo },
        afterData: { action: "reorder", sortNo: positions.get(row.id)! },
      })),
    );
  return Result.ok<void>();
}

async function changeBanner(
  tx: Transaction,
  actorId: number,
  command: z.infer<typeof bannerCommand>,
) {
  const rows = await tx.select().from(banners).orderBy(banners.sortNo, banners.id).for("update");
  if (command.action === "reorder") {
    if (
      command.before.length !== rows.length ||
      command.after.length !== rows.length ||
      new Set(command.after).size !== rows.length ||
      rows.some(
        (row, i) =>
          row.id !== command.before[i] ||
          !command.after.includes(row.id) ||
          rows.find((other) => other.id === command.after[i])?.type !== row.type ||
          (row.type === BannerType.HOME_BRICK &&
            rows.find((other) => other.id === command.after[i])?.associatedId !== row.associatedId),
      )
    )
      return Result.fail("内容已变更，请刷新");
    const positions = new Map(command.after.map((value, index) => [value, index]));
    const changed = rows.filter((row) => row.sortNo !== positions.get(row.id));
    for (const row of changed)
      await tx
        .update(banners)
        .set({ sortNo: positions.get(row.id)! })
        .where(eq(banners.id, row.id));
    if (changed.length)
      await tx.insert(contentEditEvents).values(
        changed.map((row) => ({
          actorId,
          resource: "banner",
          resourceId: row.id,
          beforeData: { sortNo: row.sortNo },
          afterData: { action: "reorder", sortNo: positions.get(row.id)! },
        })),
      );
    return Result.ok<void>();
  }
  const row = rows.find((value) => value.id === command.id);
  if (
    !row ||
    !command.expected ||
    (["type", "src", "href", "target", "associatedId", "sortNo", "enabled"] as const).some(
      (key) => row[key] !== command.expected[key],
    )
  )
    return Result.fail("内容已变更，请刷新");
  if (command.action === "delete") {
    await tx.delete(banners).where(eq(banners.id, row.id));
    await tx.insert(contentEditEvents).values({
      actorId,
      resource: "banner",
      resourceId: row.id,
      beforeData: row,
      afterData: { action: "delete" },
    });
    return Result.ok<void>();
  }
  await tx.update(banners).set({ enabled: !row.enabled }).where(eq(banners.id, row.id));
  await tx.insert(contentEditEvents).values({
    actorId,
    resource: "banner",
    resourceId: row.id,
    beforeData: row,
    afterData: { enabled: !row.enabled },
  });
  return Result.ok<void>();
}

async function changeVideo(
  tx: Transaction,
  actorId: number,
  command: z.infer<typeof videoCommand>,
): Promise<Result<void>> {
  const conflict = () => Result.fail("video.changed");
  if (command.action === "reorder") {
    const rows = await tx
      .select({ id: videos.id, sortNo: videos.sortNo })
      .from(videos)
      .orderBy(videos.sortNo, videos.id)
      .for("update");
    const { before, after } = command;
    const positions = new Map(after.map((value, index) => [value, index]));
    if (
      before.length !== rows.length ||
      after.length !== rows.length ||
      positions.size !== rows.length ||
      rows.some((row, i) => before[i] !== row.id || !positions.has(row.id))
    )
      return conflict();
    // Reuse sparse slots unless the id tie-breaker would undo the requested order.
    const needsRenumbering = rows.some(
      (row, i) => i > 0 && rows[i - 1].sortNo === row.sortNo && after[i - 1] > after[i],
    );
    if (!needsRenumbering) rows.forEach((row, i) => positions.set(after[i], row.sortNo));
    const changed = rows.filter((row) => row.sortNo !== positions.get(row.id));
    if (!changed.length) return Result.ok<void>();
    const cases = changed.map((row) => sql`when ${row.id} then ${positions.get(row.id)!}`);
    await tx
      .update(videos)
      .set({
        sortNo: sql`case ${videos.id} ${sql.join(cases, sql.raw(" "))} else ${videos.sortNo} end`,
      })
      .where(
        inArray(
          videos.id,
          changed.map((row) => row.id),
        ),
      );
    await tx.insert(contentEditEvents).values(
      changed.map((row) => ({
        actorId,
        resource: "video",
        resourceId: row.id,
        beforeData: { sortNo: row.sortNo },
        afterData: { action: "reorder", sortNo: positions.get(row.id) },
      })),
    );
    return Result.ok<void>();
  }
  const [row] = await tx.select().from(videos).where(eq(videos.id, command.id)).for("update");
  const { expected } = command;
  if (
    !row ||
    (Object.keys(expected) as (keyof typeof expected)[]).some((key) =>
      key === "translations"
        ? !equalTranslations(row.translations, expected.translations)
        : row[key] !== expected[key],
    )
  )
    return conflict();
  if (command.action === "delete") {
    // Video records have no dependent product rows. URLs can be shared, so never remove media.
    await tx.delete(videos).where(eq(videos.id, row.id));
  } else {
    if (
      !row.enabled &&
      !videoEdit.safeParse({ ...row, kind: "video", description: row.description ?? "" }).success
    )
      return Result.fail("video.invalid");
    await tx.update(videos).set({ enabled: !row.enabled }).where(eq(videos.id, row.id));
  }
  await tx.insert(contentEditEvents).values({
    actorId,
    resource: "video",
    resourceId: row.id,
    beforeData: row,
    afterData: command.action === "delete" ? { action: "delete" } : { enabled: !row.enabled },
  });
  return Result.ok<void>();
}

const draftId = z
  .number()
  .int()
  .safe()
  .refine((value) => value !== 0);
const heroDraftItem = z.object({ type: z.enum(HeroType), id });
const heroDraftSnapshot = z.array(
  z.object({
    id: draftId,
    name: z.string(),
    translations: nameTranslations,
    items: z.array(heroDraftItem),
  }),
);
const heroDraftCommand = z.object({
  kind: z.literal("heroDraft"),
  action: z.literal("save"),
  expected: heroDraftSnapshot,
  deletedIds: z.array(id),
  draft: z.array(
    z.object({ id: draftId, name, translations: nameTranslations, items: z.array(heroDraftItem) }),
  ),
});
const navDraftSnapshot = z.array(
  z.object({
    id: draftId,
    name: z.string(),
    translations: nameTranslations,
    href: z.string().nullable(),
    items: z.array(id),
  }),
);
const navDraftCommand = z.object({
  kind: z.literal("navDraft"),
  action: z.literal("save"),
  expected: navDraftSnapshot,
  deletedIds: z.array(id),
  draft: z.array(
    z.object({
      id: draftId,
      name,
      translations: nameTranslations,
      href: z.string().nullable(),
      items: z.array(id),
    }),
  ),
});
const navDraftConfig = z
  .object({ href: z.union([url(255), z.null(), z.literal("")]), items: ids.max(6) })
  .refine((value) => Boolean(value.href) !== Boolean(value.items.length));
const floorDraftSnapshot = z.array(
  z.object({
    id: draftId,
    name: z.string(),
    translations: nameTranslations,
    tabs: z.array(
      z.object({
        id: draftId,
        name: z.string(),
        translations: nameTranslations,
        keyword: z.string(),
        items: z.array(id),
      }),
    ),
    ads: z.array(
      z.object({
        id: draftId,
        src: z.string(),
        href: z.string(),
        target: z.enum(TargetType),
        enabled: z.boolean(),
      }),
    ),
  }),
);
const floorDraftCommand = z.object({
  kind: z.literal("floorDraft"),
  action: z.literal("save"),
  expected: floorDraftSnapshot,
  deletedFloorIds: z.array(id).refine((values) => new Set(values).size === values.length),
  draft: z.array(
    z.object({
      id: draftId,
      name,
      translations: nameTranslations,
      tabs: z
        .array(
          z.object({
            id: draftId,
            name,
            translations: nameTranslations,
            keyword: z.string().trim().max(100),
            items: ids.max(8),
          }),
        )
        .max(4),
      ads: z.array(
        z.object({
          id: draftId,
          src: url(200),
          href: url(2000),
          target: z.enum(TargetType),
          enabled: z.boolean(),
        }),
      ),
    }),
  ),
});
const operation = z.discriminatedUnion("kind", [
  z.object({
    ...basic,
    kind: z.literal("banner"),
    type: z.enum(BannerType),
    src: url(200),
    href: url(2000),
    target: z.enum(TargetType),
    associatedId: id.nullable(),
    enabled: z.boolean().optional(),
  }),
  z.object({
    ...basic,
    kind: z.literal("quickLink"),
    title: z.string().trim().min(1).max(60),
    translations: titleTranslations,
    expectedTranslations: titleTranslations,
    expectedLocalizedBase,
    icon: url(255),
    href: url(2000),
    target: z.enum(TargetType),
    sortNo: z.number().int().min(0).max(99999).optional(),
    enabled: z.boolean().optional(),
  }),
  videoEdit,
  z.object({
    ...basic,
    kind: z.literal("nav"),
    ...namedTranslationFields,
    name,
    href: z.union([url(255), z.literal("")]),
    items: ids.max(6),
  }),
  z.object({
    ...basic,
    kind: z.literal("hero"),
    ...namedTranslationFields,
    name,
    expected: z
      .object({
        name: z.string(),
        translations: nameTranslations,
        items: z.array(z.object({ type: z.enum(HeroType), id })).max(24),
      })
      .optional(),
    items: z
      .array(z.object({ type: z.enum(HeroType), id }))
      .max(24)
      .refine((values) => new Set(values.map((v) => v.type + ":" + v.id)).size === values.length),
  }),
  z.object({ ...basic, kind: z.literal("brick"), name, ...namedTranslationFields }),
  z.object({
    ...basic,
    kind: z.literal("tab"),
    ...namedTranslationFields,
    parentId: id,
    name,
    keyword: z.string().trim().max(100),
    items: ids.max(8),
  }),
]);
export async function saveContent(input: unknown): Promise<Result<void>> {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  const result =
    input && typeof input === "object" && "action" in input
      ? (input as { kind?: string }).kind === "heroDraft"
        ? heroDraftCommand.safeParse(input)
        : (input as { kind?: string }).kind === "navDraft"
          ? navDraftCommand.safeParse(input)
          : (input as { kind?: string }).kind === "floorDraft"
            ? floorDraftCommand.safeParse(input)
            : (input as { kind?: string }).kind === "layoutOrder"
              ? layoutOrder.safeParse(input)
              : (input as { kind?: string }).kind === "banner"
                ? bannerCommand.safeParse(input)
                : (input as { kind?: string }).kind === "nav"
                  ? navDelete.safeParse(input)
                  : (input as { kind?: string }).kind === "quickLink"
                    ? quickLinkCommand.safeParse(input)
                    : videoCommand.safeParse(input)
      : operation.safeParse(input);
  if (!result.success) return Result.fail("请核对内容字段、图片链接与关联商品");
  const d = result.data;
  if (d.kind === "video" && !("action" in d) && !d.id && d.enabled === undefined)
    return Result.fail("video.invalid");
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
      if (d.kind === "heroDraft")
        return saveHeroDraft(tx, actorId, d.expected, d.draft, d.deletedIds);
      if (d.kind === "navDraft")
        return saveNavigationDraft(
          tx,
          actorId,
          d.expected,
          d.draft,
          d.deletedIds,
          (row) => navDraftConfig.safeParse(row).success,
        );
      if (d.kind === "floorDraft")
        return saveFloorDraft(tx, actorId, d.expected, d.draft, d.deletedFloorIds);
      if (d.kind === "layoutOrder") return reorderLayout(tx, actorId, d);
      if ("action" in d)
        return d.kind === "banner"
          ? changeBanner(tx, actorId, d)
          : d.kind === "nav"
            ? deleteNav(tx, actorId, d)
            : d.kind === "quickLink"
              ? changeQuickLink(tx, actorId, d)
              : changeVideo(tx, actorId, d);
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
      if (
        existing &&
        "expectedLocalizedBase" in d &&
        d.expectedLocalizedBase &&
        Object.entries(d.expectedLocalizedBase).some(
          ([field, value]) =>
            value !== undefined &&
            String((existing as Record<string, unknown>)[field] ?? "") !== value,
        )
      )
        return Result.fail("内容已变更，请刷新");
      if (
        existing &&
        "expectedTranslations" in d &&
        d.expectedTranslations !== undefined &&
        "translations" in existing &&
        !equalTranslations(existing.translations, d.expectedTranslations)
      )
        return Result.fail("内容已变更，请刷新");
      if (d.kind === "nav" && Boolean(d.href) === Boolean(d.items.length))
        return Result.fail("请选择直接跳转或关联商品");
      let resourceId = d.id,
        before: unknown = existing ?? null;
      if (d.kind === "banner") {
        if (existing && (!("type" in existing) || existing.type !== d.type))
          return Result.fail("广告展示位置不可修改");
        if (d.type === BannerType.HOME_BRICK) {
          if (existing && "associatedId" in existing && existing.associatedId !== d.associatedId)
            return Result.fail("楼层广告的关联楼层不可修改");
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
          if (
            !existing &&
            (
              await tx
                .select({ id: banners.id })
                .from(banners)
                .where(
                  and(
                    eq(banners.type, BannerType.HOME_BRICK),
                    eq(banners.associatedId, d.associatedId),
                  ),
                )
                .for("update")
            ).length >= 2
          )
            return Result.fail("每个楼层最多配置两张广告");
        }
        const value = {
          type: d.type,
          src: d.src,
          href: d.href,
          target: d.target,
          associatedId: d.type === BannerType.HOME_BRICK ? d.associatedId : null,
        };
        if (resourceId) await tx.update(banners).set(value).where(eq(banners.id, resourceId));
        else {
          const [last] = await tx
            .select({ sortNo: banners.sortNo })
            .from(banners)
            .orderBy(desc(banners.sortNo))
            .limit(1)
            .for("update");
          const [created] = await tx
            .insert(banners)
            .values({ ...value, enabled: d.enabled ?? true, sortNo: (last?.sortNo ?? -1) + 1 })
            .$returningId();
          resourceId = created.id;
        }
      } else if (d.kind === "quickLink") {
        const value = {
          translations: d.translations,
          title: d.title,
          icon: d.icon,
          href: d.href,
          target: d.target,
        };
        if (resourceId) {
          await tx
            .update(layoutQuickLinks)
            .set({ ...value, ...(d.enabled === undefined ? {} : { enabled: d.enabled }) })
            .where(eq(layoutQuickLinks.id, resourceId));
        } else {
          const [last] = await tx
            .select({ sortNo: layoutQuickLinks.sortNo })
            .from(layoutQuickLinks)
            .orderBy(desc(layoutQuickLinks.sortNo))
            .limit(1)
            .for("update");
          const [created] = await tx
            .insert(layoutQuickLinks)
            .values({ ...value, sortNo: (last?.sortNo ?? -1) + 1, enabled: d.enabled ?? true })
            .$returningId();
          resourceId = created.id;
        }
      } else if (d.kind === "video") {
        const value = {
          translations: d.translations,
          title: d.title,
          videoUrl: d.videoUrl,
          coverUrl: d.coverUrl,
          description: d.description,
          enabled: d.enabled,
        };
        if (resourceId) await tx.update(videos).set(value).where(eq(videos.id, resourceId));
        else {
          const [last] = await tx
            .select({ sortNo: videos.sortNo })
            .from(videos)
            .orderBy(desc(videos.sortNo))
            .limit(1)
            .for("update");
          const [created] = await tx
            .insert(videos)
            .values({ ...value, sortNo: (last?.sortNo ?? -1) + 1 })
            .$returningId();
          resourceId = created.id;
        }
      } else if (d.kind === "brick") {
        if (resourceId)
          await tx
            .update(layoutBricks)
            .set({ name: d.name, translations: d.translations })
            .where(eq(layoutBricks.id, resourceId));
        else
          [resourceId] = (
            await tx
              .insert(layoutBricks)
              .values({ name: d.name, translations: d.translations })
              .$returningId()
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
              .set({ name: d.name, href: d.href || null, translations: d.translations })
              .where(eq(layoutHeaderNavs.id, resourceId));
            await tx
              .delete(layoutHeaderNavItems)
              .where(eq(layoutHeaderNavItems.parentId, resourceId));
          } else
            [resourceId] = (
              await tx
                .insert(layoutHeaderNavs)
                .values({ name: d.name, href: d.href || null, translations: d.translations })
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
              .set({
                name: d.name,
                keyword: d.keyword || null,
                parentId: d.parentId,
                translations: d.translations,
              })
              .where(eq(layoutBrickTabs.id, resourceId));
            await tx
              .delete(layoutBrickTabItems)
              .where(eq(layoutBrickTabItems.parentId, resourceId));
          } else
            [resourceId] = (
              await tx
                .insert(layoutBrickTabs)
                .values({
                  name: d.name,
                  keyword: d.keyword || null,
                  parentId: d.parentId,
                  translations: d.translations,
                })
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
              .where(eq(layoutHeroCategoryItems.parentId, resourceId))
              .orderBy(layoutHeroCategoryItems.id)
              .for("update"),
          };
          if (
            d.expected &&
            (d.expected.name !== (existing && "name" in existing ? existing.name : undefined) ||
              (d.expected.translations !== undefined &&
                existing &&
                "translations" in existing &&
                !equalTranslations(existing.translations, d.expected.translations)) ||
              JSON.stringify(d.expected.items.map((item) => [item.type, item.id])) !==
                JSON.stringify(
                  (before as { items: (typeof layoutHeroCategoryItems.$inferSelect)[] }).items.map(
                    (item) => [item.type, item.associatedId],
                  ),
                ))
          )
            return Result.fail("内容已变更，请刷新");
          await tx
            .update(layoutHeroCategories)
            .set({ name: d.name, translations: d.translations })
            .where(eq(layoutHeroCategories.id, resourceId));
          await tx
            .delete(layoutHeroCategoryItems)
            .where(eq(layoutHeroCategoryItems.parentId, resourceId));
        } else
          [resourceId] = (
            await tx
              .insert(layoutHeroCategories)
              .values({ name: d.name, translations: d.translations })
              .$returningId()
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
      if (
        !d.id &&
        (d.kind === "nav" || d.kind === "hero" || d.kind === "brick" || d.kind === "tab")
      ) {
        if (await hasHomeLayoutOrder())
          await tx.execute(
            sql`update ${table} set sort_no = ${resourceId} where ${table.id} = ${resourceId}`,
          );
      }
      await tx
        .insert(contentEditEvents)
        .values({ actorId, resource: d.kind, resourceId, beforeData: before, afterData: d });
      return Result.ok<void>();
    });
  } catch {
    return Result.fail("保存失败，请核对名称是否重复或链接长度是否符合要求");
  }
}
