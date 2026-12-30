import { equalTranslations, canonicalTranslations } from "./content-translations";
import { and, eq, inArray, sql } from "drizzle-orm";
import { BannerType } from "@/enums/banner";
import {
  banners,
  contentEditEvents,
  layoutBricks,
  layoutBrickTabs,
  layoutBrickTabItems,
  products,
} from "@/lib/schema";
import { homeLayoutOrder, hasHomeLayoutOrder } from "@/modules/storefront/layout-order";
import type { Transaction } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { floorSnapshot, sameFloorDraft, type FloorDraft } from "./floor-draft";

/** Check all user-editable state before doing a single write. All mutations run
 * under the caller's transaction; unrelated banners and associations are untouched. */
export async function saveFloorDraft(
  tx: Transaction,
  actorId: number,
  expected: FloorDraft,
  draft: FloorDraft,
  deletedFloorIds: number[] = [],
) {
  if (!(await hasHomeLayoutOrder())) return Result.fail("首页排序需要先更新数据库结构");
  const bricks = await tx
    .select()
    .from(layoutBricks)
    .orderBy(homeLayoutOrder(layoutBricks, true), layoutBricks.id)
    .for("update");
  const tabs = await tx
    .select()
    .from(layoutBrickTabs)
    .orderBy(homeLayoutOrder(layoutBrickTabs, true), layoutBrickTabs.id)
    .for("update");
  const tabItems = await tx
    .select()
    .from(layoutBrickTabItems)
    .orderBy(layoutBrickTabItems.id)
    .for("update");
  const ads = await tx
    .select()
    .from(banners)
    .where(eq(banners.type, BannerType.HOME_BRICK))
    .orderBy(banners.sortNo, banners.id)
    .for("update");
  const before = floorSnapshot({ bricks, tabs, tabItems, ads });
  if (!sameFloorDraft(before, expected)) return Result.fail("内容已变更，请刷新");
  const floorIds = new Set(draft.map((floor) => floor.id));
  const original = new Map(before.map((floor) => [floor.id, floor]));
  const deleted = new Set(deletedFloorIds);
  // Whole-floor deletion must be explicitly requested; omissions alone never delete data.
  // Existing tabs and ads cannot be moved to a different floor.
  if (
    floorIds.size !== draft.length ||
    deleted.size !== deletedFloorIds.length ||
    deletedFloorIds.some((id) => !original.has(id) || floorIds.has(id)) ||
    before.some((floor) => !floorIds.has(floor.id) && !deleted.has(floor.id)) ||
    draft.some((floor) => {
      const existing = original.get(floor.id);
      return (
        (floor.id > 0 && !existing) ||
        new Set(floor.tabs.map((tab) => tab.id)).size !== floor.tabs.length ||
        new Set(floor.ads.map((ad) => ad.id)).size !== floor.ads.length ||
        floor.tabs.some((tab) => tab.id > 0 && !existing?.tabs.some((old) => old.id === tab.id)) ||
        floor.ads.some((ad) => ad.id > 0 && !existing?.ads.some((old) => old.id === ad.id))
      );
    })
  )
    return Result.fail("楼层关联已变更，请刷新");
  if (
    draft.some(
      (floor) =>
        floor.ads.length > 2 &&
        JSON.stringify(floor.ads) !== JSON.stringify(original.get(floor.id)?.ads),
    )
  )
    return Result.fail("每个楼层最多配置两张广告");
  // Preserve unrelated stored associations, even if their product row no longer exists.
  // Only newly introduced associations must refer to a current product.
  const productIds = [
    ...new Set(
      draft.flatMap((floor) =>
        floor.tabs.flatMap((tab) => {
          const old = original.get(floor.id)?.tabs.find((item) => item.id === tab.id);
          return tab.items.filter((id) => !old?.items.includes(id));
        }),
      ),
    ),
  ];
  if (productIds.length) {
    const matched = await tx
      .select({ id: products.id })
      .from(products)
      .where(inArray(products.id, productIds));
    if (matched.length !== productIds.length) return Result.fail("关联商品不存在");
  }
  if (sameFloorDraft(before, draft)) return Result.ok<void>();
  for (const floorId of deletedFloorIds) {
    const floor = original.get(floorId)!;
    const tabIds = floor.tabs.map((tab) => tab.id);
    if (tabIds.length) {
      await tx.delete(layoutBrickTabItems).where(inArray(layoutBrickTabItems.parentId, tabIds));
      await tx
        .delete(layoutBrickTabs)
        .where(and(eq(layoutBrickTabs.parentId, floorId), inArray(layoutBrickTabs.id, tabIds)));
      await tx.insert(contentEditEvents).values(
        floor.tabs.map((tab) => ({
          actorId,
          resource: "tab",
          resourceId: tab.id,
          beforeData: tab,
          afterData: { action: "delete", parentId: floorId },
        })),
      );
    }
    const adIds = floor.ads.map((ad) => ad.id);
    if (adIds.length) {
      await tx
        .delete(banners)
        .where(
          and(
            eq(banners.type, BannerType.HOME_BRICK),
            eq(banners.associatedId, floorId),
            inArray(banners.id, adIds),
          ),
        );
      await tx.insert(contentEditEvents).values(
        floor.ads.map((ad) => ({
          actorId,
          resource: "banner",
          resourceId: ad.id,
          beforeData: ad,
          afterData: { action: "delete", associatedId: floorId },
        })),
      );
    }
    await tx.delete(layoutBricks).where(eq(layoutBricks.id, floorId));
    await tx.insert(contentEditEvents).values({
      actorId,
      resource: "floorDraft",
      resourceId: floorId,
      beforeData: floor,
      afterData: { action: "delete" },
    });
  }
  const reordered =
    before.map((floor) => floor.id).join(",") !== draft.map((floor) => floor.id).join(",");
  for (const [floorIndex, floor] of draft.entries()) {
    const existing = original.get(floor.id);
    let floorId = floor.id;
    if (!existing) {
      const [created] = await tx
        .insert(layoutBricks)
        .values({
          name: floor.name,
          translations: canonicalTranslations(floor.translations) ?? null,
        })
        .$returningId();
      floorId = created.id;
    } else if (
      existing.name !== floor.name ||
      !equalTranslations(existing.translations, floor.translations)
    ) {
      await tx
        .update(layoutBricks)
        .set({ name: floor.name, translations: canonicalTranslations(floor.translations) ?? null })
        .where(eq(layoutBricks.id, floorId));
    }
    if (reordered)
      await tx.execute(
        sql`update ${layoutBricks} set sort_no = ${floorIndex} where ${layoutBricks.id} = ${floorId}`,
      );
    const oldTabs = new Map(existing?.tabs.map((tab) => [tab.id, tab]));
    const oldAds = new Map(existing?.ads.map((ad) => [ad.id, ad]));
    const tabOrderChanged =
      existing?.tabs.map((tab) => tab.id).join(",") !== floor.tabs.map((tab) => tab.id).join(",");
    const adOrderChanged =
      existing?.ads.map((ad) => ad.id).join(",") !== floor.ads.map((ad) => ad.id).join(",");
    for (const deleted of oldTabs.values()) {
      if (floor.tabs.some((tab) => tab.id === deleted.id)) continue;
      await tx.delete(layoutBrickTabItems).where(eq(layoutBrickTabItems.parentId, deleted.id));
      await tx
        .delete(layoutBrickTabs)
        .where(and(eq(layoutBrickTabs.id, deleted.id), eq(layoutBrickTabs.parentId, floorId)));
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "tab",
        resourceId: deleted.id,
        beforeData: deleted,
        afterData: { action: "delete" },
      });
    }
    for (const [tabIndex, tab] of floor.tabs.entries()) {
      const old = oldTabs.get(tab.id);
      let tabId = tab.id;
      if (!old) {
        const [created] = await tx
          .insert(layoutBrickTabs)
          .values({
            parentId: floorId,
            name: tab.name,
            keyword: tab.keyword,
            translations: canonicalTranslations(tab.translations) ?? null,
          })
          .$returningId();
        tabId = created.id;
      } else if (
        old.name !== tab.name ||
        old.keyword !== tab.keyword ||
        !equalTranslations(old.translations, tab.translations)
      ) {
        await tx
          .update(layoutBrickTabs)
          .set({
            name: tab.name,
            keyword: tab.keyword,
            translations: canonicalTranslations(tab.translations) ?? null,
          })
          .where(eq(layoutBrickTabs.id, tabId));
      }
      if (tabOrderChanged)
        await tx.execute(
          sql`update ${layoutBrickTabs} set sort_no = ${tabIndex} where ${layoutBrickTabs.id} = ${tabId}`,
        );
      if (!old || old.items.join(",") !== tab.items.join(",")) {
        if (old)
          await tx.delete(layoutBrickTabItems).where(eq(layoutBrickTabItems.parentId, tabId));
        if (tab.items.length)
          await tx
            .insert(layoutBrickTabItems)
            .values(tab.items.map((productId) => ({ parentId: tabId, productId })));
      }
      if (!old || JSON.stringify(old) !== JSON.stringify(tab))
        await tx.insert(contentEditEvents).values({
          actorId,
          resource: "tab",
          resourceId: tabId,
          beforeData: old ?? null,
          afterData: { ...tab, id: tabId, parentId: floorId },
        });
    }
    for (const deleted of oldAds.values()) {
      if (floor.ads.some((ad) => ad.id === deleted.id)) continue;
      await tx
        .delete(banners)
        .where(
          and(
            eq(banners.id, deleted.id),
            eq(banners.associatedId, floorId),
            eq(banners.type, BannerType.HOME_BRICK),
          ),
        );
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "banner",
        resourceId: deleted.id,
        beforeData: deleted,
        afterData: { action: "delete" },
      });
    }
    for (const [adIndex, ad] of floor.ads.entries()) {
      const old = oldAds.get(ad.id);
      const { id: adId, ...value } = ad;
      if (!old) {
        const [created] = await tx
          .insert(banners)
          .values({ ...value, type: BannerType.HOME_BRICK, associatedId: floorId, sortNo: adIndex })
          .$returningId();
        await tx.insert(contentEditEvents).values({
          actorId,
          resource: "banner",
          resourceId: created.id,
          beforeData: null,
          afterData: { ...value, type: BannerType.HOME_BRICK, associatedId: floorId },
        });
      } else if (adOrderChanged || JSON.stringify(old) !== JSON.stringify(ad)) {
        await tx
          .update(banners)
          .set({ ...value, ...(adOrderChanged ? { sortNo: adIndex } : {}) })
          .where(eq(banners.id, adId));
        await tx.insert(contentEditEvents).values({
          actorId,
          resource: "banner",
          resourceId: adId,
          beforeData: old,
          afterData: ad,
        });
      }
    }
    if (!existing || JSON.stringify(existing) !== JSON.stringify(floor) || reordered)
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "floorDraft",
        resourceId: floorId,
        beforeData: existing ?? null,
        afterData: { ...floor, id: floorId, position: floorIndex },
      });
  }
  return Result.ok<void>();
}
