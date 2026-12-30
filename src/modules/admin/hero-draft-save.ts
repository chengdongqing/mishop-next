import { equalTranslations, canonicalTranslations } from "./content-translations";
import { eq, inArray, sql } from "drizzle-orm";
import {
  layoutHeroCategories,
  layoutHeroCategoryItems,
  products,
  productCategories,
  productLabels,
  contentEditEvents,
} from "@/lib/schema";
import { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";
import { homeLayoutOrder, hasHomeLayoutOrder } from "@/modules/storefront/layout-order";
import type { Transaction } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { heroSnapshot, heroItemKey, sameHeroDraft, type HeroDraft } from "./hero-draft";

export async function saveHeroDraft(
  tx: Transaction,
  actorId: number,
  expected: HeroDraft,
  draft: HeroDraft,
  deletedIds: number[],
) {
  if (!(await hasHomeLayoutOrder())) return Result.fail("首页排序需要先更新数据库结构");
  const hero = await tx
    .select()
    .from(layoutHeroCategories)
    .orderBy(homeLayoutOrder(layoutHeroCategories, true), layoutHeroCategories.id)
    .for("update");
  const heroItems = await tx
    .select()
    .from(layoutHeroCategoryItems)
    .orderBy(layoutHeroCategoryItems.id)
    .for("update");
  const before = heroSnapshot({ hero, heroItems });
  if (!sameHeroDraft(before, expected)) return Result.fail("内容已变更，请刷新");
  const original = new Map(before.map((row) => [row.id, row]));
  const current = new Set(draft.map((row) => row.id));
  const removed = new Set(deletedIds);
  if (
    current.size !== draft.length ||
    removed.size !== deletedIds.length ||
    deletedIds.some((id) => !original.has(id) || current.has(id)) ||
    before.some((row) => !current.has(row.id) && !removed.has(row.id)) ||
    draft.some((row) => row.id > 0 && !original.has(row.id))
  )
    return Result.fail("首屏分类关联已变更，请刷新");
  if (new Set(draft.map((row) => row.name)).size !== draft.length)
    return Result.fail("分类入口名称不能重复");
  // The storefront shows up to ten category entries. Preserve stored
  // configurations above that limit unless the operator explicitly reduces them.
  if (draft.length > 10 && draft.some((row) => !original.has(row.id)))
    return Result.fail("首屏最多配置十个分类入口");
  const sameItems = (a: HeroDraft[number]["items"], b: HeroDraft[number]["items"]) =>
    JSON.stringify(a) === JSON.stringify(b);
  if (
    draft.some((row) => {
      const old = original.get(row.id);
      return (
        (!old || !sameItems(old.items, row.items)) &&
        (row.items.length > 24 || new Set(row.items.map(heroItemKey)).size !== row.items.length)
      );
    })
  )
    return Result.fail("每个分类入口最多关联二十四项内容且不能重复");
  const added = draft.flatMap((row) => {
    const old = new Set(original.get(row.id)?.items.map(heroItemKey));
    return row.items.filter((item) => !old.has(heroItemKey(item)));
  });
  for (const [type, table] of [
    [HeroType.PRODUCT, products],
    [HeroType.CATEGORY, productCategories],
    [HeroType.LABEL, productLabels],
  ] as const) {
    const ids = [...new Set(added.filter((item) => item.type === type).map((item) => item.id))];
    if (!ids.length) continue;
    const matched = await tx.select({ id: table.id }).from(table).where(inArray(table.id, ids));
    if (matched.length !== ids.length) return Result.fail("关联商品、分类或标签不存在");
  }
  if (sameHeroDraft(before, draft)) return Result.ok<void>();
  for (const id of deletedIds) {
    await tx.delete(layoutHeroCategoryItems).where(eq(layoutHeroCategoryItems.parentId, id));
    await tx.delete(layoutHeroCategories).where(eq(layoutHeroCategories.id, id));
    await tx.insert(contentEditEvents).values({
      actorId,
      resource: "hero",
      resourceId: id,
      beforeData: original.get(id),
      afterData: { action: "delete" },
    });
  }
  const reordered = before.map((row) => row.id).join(",") !== draft.map((row) => row.id).join(",");
  for (const [position, row] of draft.entries()) {
    const old = original.get(row.id);
    let id = row.id;
    if (!old) {
      const [created] = await tx
        .insert(layoutHeroCategories)
        .values({ name: row.name, translations: canonicalTranslations(row.translations) ?? null })
        .$returningId();
      id = created.id;
    } else if (old.name !== row.name || !equalTranslations(old.translations, row.translations))
      await tx
        .update(layoutHeroCategories)
        .set({ name: row.name, translations: canonicalTranslations(row.translations) ?? null })
        .where(eq(layoutHeroCategories.id, id));
    if (reordered)
      await tx.execute(
        sql`update ${layoutHeroCategories} set sort_no = ${position} where ${layoutHeroCategories.id} = ${id}`,
      );
    if (!old || !sameItems(old.items, row.items)) {
      if (old)
        await tx.delete(layoutHeroCategoryItems).where(eq(layoutHeroCategoryItems.parentId, id));
      if (row.items.length)
        await tx
          .insert(layoutHeroCategoryItems)
          .values(
            row.items.map((item) => ({ parentId: id, type: item.type, associatedId: item.id })),
          );
    }
    if (!old || JSON.stringify(old) !== JSON.stringify(row) || reordered)
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "hero",
        resourceId: id,
        beforeData: old ?? null,
        afterData: { ...row, id, position },
      });
  }
  return Result.ok<void>();
}
