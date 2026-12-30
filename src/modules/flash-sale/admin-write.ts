import type { Database, Transaction } from "@/infrastructure/database";
import { adminReaders, productSkus, contentEditEvents } from "@/lib/schema";
import { eq, inArray, and, isNull, sql } from "drizzle-orm";
import Decimal from "decimal.js";
import { positiveId } from "@/modules/cart/rules";
import { sessionInput } from "./policy";
import { lockNativePublicationMeta } from "@/modules/cart/native-publication-guard";
import { canManageCampaign } from "@/modules/admin/admin-permissions";
import { equalTranslations } from "@/modules/admin/content-translations";
import { Result } from "@/lib/result";
const utc = (value: string) => new Date(value).toISOString().replace("T", " ").slice(0, 23);
async function permitted(tx: Transaction, userId: number) {
  const [grant] = await tx
    .select({
      content: adminReaders.canManageFlashSales,
      canEditCatalog: adminReaders.canEditCatalog,
      canPublish: adminReaders.canPublish,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, userId))
    .for("share");
  return !!grant && canManageCampaign(grant, grant.content);
}
async function activationError(
  tx: Transaction,
  input: {
    id?: number;
    startsAt: string;
    endsAt: string;
    items: { skuId: number; price: string }[];
  },
  skuMap: Map<number, { id: number; price: string; productId: number }>,
) {
  if (
    !input.items.length ||
    input.items.length > 100 ||
    input.items.some((item) => {
      const sku = skuMap.get(item.skuId);
      return !sku || new Decimal(item.price).lte(0) || new Decimal(item.price).gte(sku.price);
    })
  )
    return "闪购价必须低于当前普通销售价";
  const productIds = [...new Set(input.items.map((i) => skuMap.get(i.skuId)!.productId))].sort(
    (a, b) => a - b,
  );
  // Lock every referenced product, not just rows that happen to match an invalid predicate.
  // Publication or launch scheduling cannot race past the activation check.
  const [catalog] = await tx.execute(
    sql`SELECT id,enabled FROM products WHERE id IN (${sql.join(
      productIds.map((i) => sql`${i}`),
      sql`,`,
    )}) ORDER BY id FOR SHARE`,
  );
  const productRows = catalog as unknown as { id: number; enabled: number }[];
  if (productRows.length !== productIds.length || productRows.some((p) => !Number(p.enabled)))
    return "仅上架且无需个性化设计的商品可参与闪购";

  const [invalid] = await tx.execute(
    sql`SELECT p.id FROM products p LEFT JOIN product_customization_configs c ON c.product_id=p.id WHERE p.id IN (${sql.join(
      productIds.map((i) => sql`${i}`),
      sql`,`,
    )}) AND (p.enabled=0 OR c.published_revision IS NOT NULL) LIMIT 1 FOR SHARE`,
  );
  if ((invalid as unknown as unknown[]).length) return "仅上架且无需个性化设计的商品可参与闪购";
  const [launchBlocked] = await tx.execute(
    sql`SELECT p.id FROM products p WHERE p.id IN (${sql.join(
      productIds.map((i) => sql`${i}`),
      sql`,`,
    )}) AND (p.launch_status='paused' OR (p.launch_status='scheduled' AND (p.launch_starts_at IS NULL OR p.launch_starts_at>${utc(input.startsAt)}))) LIMIT 1 FOR SHARE`,
  );
  if ((launchBlocked as unknown as unknown[]).length) return "首发时间晚于闪购开始或已暂停";
  const [overlaps] = await tx.execute(
    sql`SELECT i.id FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id WHERE s.enabled=1 AND s.id<>${input.id ?? 0} AND i.sku_id IN (${sql.join(
      input.items.map((i) => sql`${i.skuId}`),
      sql`,`,
    )}) AND s.starts_at<${utc(input.endsAt)} AND s.ends_at>${utc(input.startsAt)} LIMIT 1 FOR UPDATE`,
  );
  if ((overlaps as unknown as unknown[]).length) return "同一SKU的闪购场次时间冲突";
  return null;
}

export async function saveFlashSession(db: Database, userId: number, raw: unknown) {
  const parsed = sessionInput.safeParse(raw);
  if (!parsed.success) return Result.fail("活动配置无效");
  const d = parsed.data;
  try {
    return await db.transaction(async (tx) => {
      if (!(await permitted(tx, userId))) return Result.fail("权限不足");
      await lockNativePublicationMeta(tx);
      const [priorRows] = d.id
        ? await tx.execute(sql`SELECT sku_id FROM flash_sale_items WHERE session_id=${d.id}`)
        : [[]];
      const skuIds = [
        ...new Set([
          ...d.items.map((i) => i.skuId),
          ...(priorRows as unknown as { sku_id: number }[]).map((i) => Number(i.sku_id)),
        ]),
      ].sort((a, b) => a - b);
      const skus = await tx
        .select({ id: productSkus.id, price: productSkus.price, productId: productSkus.productId })
        .from(productSkus)
        .where(and(inArray(productSkus.id, skuIds), isNull(productSkus.deletedAt)))
        .orderBy(productSkus.id)
        .for("update");
      const skuMap = new Map(skus.map((s) => [s.id, s]));
      for (const item of d.items) {
        const sku = skuMap.get(item.skuId);
        if (
          !sku ||
          new Decimal(item.price).lte(0) ||
          (d.enabled && new Decimal(item.price).gte(sku.price))
        )
          return Result.fail("闪购价必须低于当前普通销售价");
      }
      let id = d.id;
      let before: unknown = null;
      if (id) {
        const [rows] = await tx.execute(
          sql`SELECT id,title,translations,starts_at,ends_at,enabled FROM flash_sale_sessions WHERE id=${id} FOR UPDATE`,
        );
        if (!(rows as unknown as unknown[]).length) return Result.fail("活动不存在");
        const prior = (rows as unknown as { title: string; translations: unknown }[])[0];
        if (d.expectedTitle !== undefined && prior.title !== d.expectedTitle)
          return Result.fail("内容已变更，请刷新");
        const current = prior.translations;
        const parsedCurrent = typeof current === "string" ? JSON.parse(current) : current;
        if (
          d.expectedTranslations !== undefined &&
          !equalTranslations(parsedCurrent, d.expectedTranslations)
        )
          return Result.fail("内容已变更，请刷新");
        const [existing] = await tx.execute(
          sql`SELECT id,sku_id,price,capacity,per_user_limit,reserved FROM flash_sale_items WHERE session_id=${id} FOR UPDATE`,
        );
        before = { session: (rows as unknown as Record<string, unknown>[])[0], items: existing };
        const original = existing as unknown as { id: number; sku_id: number; reserved: number }[];
        if (original.some((i) => !d.items.some((x) => x.skuId === Number(i.sku_id))))
          return Result.fail("已有场次不允许移除SKU；请停用并新建场次");
        for (const item of d.items) {
          const old = original.find((i) => Number(i.sku_id) === item.skuId);
          if (old && item.capacity < Number(old.reserved))
            return Result.fail("活动库存不得低于已锁定数量");
        }
      }
      if (d.enabled) {
        const error = await activationError(tx, d, skuMap);
        if (error) return Result.fail(error);
      }
      if (id) {
        await tx.execute(
          sql`UPDATE flash_sale_sessions SET title=${d.title},translations=COALESCE(${d.translations === undefined ? null : JSON.stringify(d.translations)},translations),starts_at=${utc(d.startsAt)},ends_at=${utc(d.endsAt)},enabled=${d.enabled} WHERE id=${id}`,
        );
      } else {
        const [insert] = await tx.execute(
          sql`INSERT INTO flash_sale_sessions(title,translations,starts_at,ends_at,enabled) VALUES(${d.title},${d.translations === undefined ? null : JSON.stringify(d.translations)},${utc(d.startsAt)},${utc(d.endsAt)},${d.enabled})`,
        );
        id = Number((insert as unknown as { insertId: number }).insertId);
      }
      for (const item of d.items)
        await tx.execute(
          sql`INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(${id},${item.skuId},${item.price},${item.capacity},${item.perUserLimit}) ON DUPLICATE KEY UPDATE price=VALUES(price),capacity=VALUES(capacity),per_user_limit=VALUES(per_user_limit)`,
        );
      await tx.insert(contentEditEvents).values({
        actorId: userId,
        resource: "flash-sale",
        resourceId: id!,
        beforeData: before,
        afterData: d,
      });
      return Result.ok(id!);
    });
  } catch {
    console.warn("Flash activity configuration declined");
    return Result.fail("无法保存活动，请重试");
  }
}

/** Enable/disable only this field; do not send stale activity prices or overwrite concurrently edited settings. */
export async function setFlashSessionEnabled(
  db: Database,
  userId: number,
  rawId: unknown,
  expected: unknown,
) {
  const parsed = positiveId.safeParse(rawId);
  if (!parsed.success || typeof expected !== "boolean") return Result.fail("活动配置无效");
  const id = parsed.data;
  try {
    return await db.transaction(async (tx) => {
      if (!(await permitted(tx, userId))) return Result.fail("权限不足");
      let skuMap = new Map<number, { id: number; price: string; productId: number }>();
      let skuIds: number[] = [];
      if (!expected) {
        await lockNativePublicationMeta(tx);
        const [initial] = await tx.execute(
          sql`SELECT sku_id skuId FROM flash_sale_items WHERE session_id=${id}`,
        );
        skuIds = (initial as unknown as { skuId: number }[])
          .map((r) => Number(r.skuId))
          .sort((a, b) => a - b);
        if (!skuIds.length) return Result.fail("活动不存在");
        const skus = await tx
          .select({
            id: productSkus.id,
            price: productSkus.price,
            productId: productSkus.productId,
          })
          .from(productSkus)
          .where(and(inArray(productSkus.id, skuIds), isNull(productSkus.deletedAt)))
          .orderBy(productSkus.id)
          .for("update");
        skuMap = new Map(skus.map((v) => [v.id, v]));
      }
      const [states] = await tx.execute(
        sql`SELECT enabled,DATE_FORMAT(starts_at,'%Y-%m-%dT%H:%i:%s.%fZ') startsAt,DATE_FORMAT(ends_at,'%Y-%m-%dT%H:%i:%s.%fZ') endsAt FROM flash_sale_sessions WHERE id=${id} FOR UPDATE`,
      );
      const state = (
        states as unknown as { enabled: number; startsAt: string; endsAt: string }[]
      )[0];
      if (!state) return Result.fail("活动不存在");
      if (Boolean(state.enabled) !== expected) return Result.fail("活动状态已变化，请刷新后重试");
      if (!expected) {
        const [items] = await tx.execute(
          sql`SELECT sku_id skuId,price FROM flash_sale_items WHERE session_id=${id} ORDER BY sku_id FOR UPDATE`,
        );
        const actual = (items as unknown as { skuId: number; price: string }[]).map((i) => ({
          ...i,
          skuId: Number(i.skuId),
        }));
        if (actual.length !== skuIds.length || actual.some((i, index) => i.skuId !== skuIds[index]))
          return Result.fail("活动状态已变化，请刷新后重试");
        const error = await activationError(
          tx,
          { id, startsAt: state.startsAt, endsAt: state.endsAt, items: actual },
          skuMap,
        );
        if (error) return Result.fail(error);
      }
      await tx.execute(sql`UPDATE flash_sale_sessions SET enabled=${!expected} WHERE id=${id}`);
      await tx.insert(contentEditEvents).values({
        actorId: userId,
        resource: "flash-sale",
        resourceId: id,
        beforeData: { enabled: expected },
        afterData: { enabled: !expected },
      });
      return Result.ok(id);
    });
  } catch {
    console.warn("Flash activity state change declined");
    return Result.fail("无法保存活动，请重试");
  }
}
