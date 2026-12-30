import { equalTranslations, canonicalTranslations } from "./content-translations";
import { eq, inArray, sql } from "drizzle-orm";
import { contentEditEvents, layoutHeaderNavs, layoutHeaderNavItems, products } from "@/lib/schema";
import { homeLayoutOrder, hasHomeLayoutOrder } from "@/modules/storefront/layout-order";
import type { Transaction } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import {
  navigationSnapshot,
  sameNavigationDraft,
  type DraftNavigation,
  type NavigationDraft,
} from "./navigation-draft";

export async function saveNavigationDraft(
  tx: Transaction,
  actorId: number,
  expected: NavigationDraft,
  draft: NavigationDraft,
  deletedIds: number[],
  validConfiguration: (item: DraftNavigation) => boolean,
) {
  if (!(await hasHomeLayoutOrder())) return Result.fail("首页排序需要先更新数据库结构");
  const navs = await tx
    .select()
    .from(layoutHeaderNavs)
    .orderBy(homeLayoutOrder(layoutHeaderNavs, true), layoutHeaderNavs.id)
    .for("update");
  const navItems = await tx
    .select()
    .from(layoutHeaderNavItems)
    .orderBy(layoutHeaderNavItems.id)
    .for("update");
  const before = navigationSnapshot({ navs, navItems });
  if (!sameNavigationDraft(before, expected)) return Result.fail("内容已变更，请刷新");
  const original = new Map(before.map((nav) => [nav.id, nav]));
  const current = new Set(draft.map((nav) => nav.id));
  const removed = new Set(deletedIds);
  if (
    current.size !== draft.length ||
    removed.size !== deletedIds.length ||
    deletedIds.some((id) => !original.has(id) || current.has(id)) ||
    before.some((nav) => !current.has(nav.id) && !removed.has(nav.id)) ||
    draft.some((nav) => nav.id > 0 && !original.has(nav.id))
  )
    return Result.fail("导航关联已变更，请刷新");
  if (new Set(draft.map((nav) => nav.name)).size !== draft.length)
    return Result.fail("导航名称不能重复");
  const changedConfiguration = (nav: DraftNavigation, old?: DraftNavigation) =>
    !old || nav.href !== old.href || nav.items.join(",") !== old.items.join(",");
  if (
    draft.some((nav) => {
      const old = original.get(nav.id);
      return changedConfiguration(nav, old) && !validConfiguration(nav);
    })
  )
    return Result.fail("请选择直接跳转或关联商品（最多六件）");
  const newProductIds = [
    ...new Set(
      draft.flatMap((nav) => nav.items.filter((id) => !original.get(nav.id)?.items.includes(id))),
    ),
  ];
  if (newProductIds.length) {
    const matched = await tx
      .select({ id: products.id })
      .from(products)
      .where(inArray(products.id, newProductIds));
    if (matched.length !== newProductIds.length) return Result.fail("关联商品不存在");
  }
  if (sameNavigationDraft(before, draft)) return Result.ok<void>();
  for (const id of deletedIds) {
    await tx.delete(layoutHeaderNavItems).where(eq(layoutHeaderNavItems.parentId, id));
    await tx.delete(layoutHeaderNavs).where(eq(layoutHeaderNavs.id, id));
    await tx.insert(contentEditEvents).values({
      actorId,
      resource: "nav",
      resourceId: id,
      beforeData: original.get(id),
      afterData: { action: "delete" },
    });
  }
  const orderChanged =
    before.map((nav) => nav.id).join(",") !== draft.map((nav) => nav.id).join(",");
  for (const [index, nav] of draft.entries()) {
    const old = original.get(nav.id);
    let id = nav.id;
    if (!old) {
      const [created] = await tx
        .insert(layoutHeaderNavs)
        .values({
          name: nav.name,
          href: nav.href || null,
          translations: canonicalTranslations(nav.translations) ?? null,
        })
        .$returningId();
      id = created.id;
    } else if (
      old.name !== nav.name ||
      old.href !== nav.href ||
      !equalTranslations(old.translations, nav.translations)
    ) {
      await tx
        .update(layoutHeaderNavs)
        .set({
          name: nav.name,
          href: nav.href || null,
          translations: canonicalTranslations(nav.translations) ?? null,
        })
        .where(eq(layoutHeaderNavs.id, id));
    }
    if (orderChanged)
      await tx.execute(
        sql`update ${layoutHeaderNavs} set sort_no = ${index} where ${layoutHeaderNavs.id} = ${id}`,
      );
    if (!old || old.items.join(",") !== nav.items.join(",")) {
      if (old) await tx.delete(layoutHeaderNavItems).where(eq(layoutHeaderNavItems.parentId, id));
      if (nav.items.length)
        await tx
          .insert(layoutHeaderNavItems)
          .values(nav.items.map((productId) => ({ parentId: id, productId })));
    }
    if (!old || JSON.stringify(old) !== JSON.stringify(nav) || orderChanged)
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "nav",
        resourceId: id,
        beforeData: old ?? null,
        afterData: { ...nav, id, position: index },
      });
  }
  return Result.ok<void>();
}
