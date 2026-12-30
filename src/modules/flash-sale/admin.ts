import {
  normalizeLocalizedContentTranslations,
  type LocalizedContentTranslations,
} from "@/i18n/localized-content";
import { getDatabase } from "@/infrastructure/database";
import { canManageCampaign } from "@/modules/admin/admin-permissions";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { currentUserId } from "@/modules/auth/session";
import { sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { isMissingFlashTable } from "./policy";
import { Result } from "@/lib/result";
export type AdminFlashSession = {
  id: number;
  title: string;
  translations?: LocalizedContentTranslations<"title"> | null;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  items: {
    id: number;
    skuId: number;
    price: string;
    capacity: number;
    reserved: number;
    perUserLimit: number | null;
  }[];
};
import { saveFlashSession, setFlashSessionEnabled } from "./admin-write";
import { selectedFlashSkus, searchFlashProducts, searchFlashSkus } from "./admin-catalog";
async function requireFlashRead() {
  const reader = await requireCatalogReader("/admin/flash-sales");
  if (!canManageCampaign(reader, reader.canManageFlashSales)) forbidden();
  return reader;
}
export async function readFlashAdmin() {
  await requireFlashRead();
  const db = getDatabase();
  try {
    const [sessions] = await db.execute(
      sql`SELECT id,title,translations,DATE_FORMAT(starts_at,'%Y-%m-%dT%H:%i:%s.%fZ') startsAt,DATE_FORMAT(ends_at,'%Y-%m-%dT%H:%i:%s.%fZ') endsAt,enabled FROM flash_sale_sessions ORDER BY starts_at DESC,id DESC LIMIT 100`,
    );
    const [items] = await db.execute(
      sql`SELECT id,session_id sessionId,sku_id skuId,price,capacity,reserved,per_user_limit perUserLimit FROM flash_sale_items WHERE session_id IN (SELECT id FROM (SELECT id FROM flash_sale_sessions ORDER BY starts_at DESC,id DESC LIMIT 100) AS recent_sessions) ORDER BY id`,
    );
    const rows = (sessions as unknown as Omit<AdminFlashSession, "items">[]).map((s) => ({
      ...s,
      translations: normalizeLocalizedContentTranslations(
        typeof s.translations === "string" ? JSON.parse(s.translations) : s.translations,
        ["title"],
      ),
      id: Number(s.id),
      enabled: Boolean(s.enabled),
      items: (items as unknown as (AdminFlashSession["items"][number] & { sessionId: number })[])
        .filter((i) => Number(i.sessionId) === Number(s.id))
        .map((i) => ({
          ...i,
          id: Number(i.id),
          skuId: Number(i.skuId),
          capacity: Number(i.capacity),
          reserved: Number(i.reserved),
          perUserLimit: i.perUserLimit === null ? null : Number(i.perUserLimit),
        })),
    }));
    const options = await selectedFlashSkus(
      db,
      rows.flatMap((s) => s.items.map((i) => i.skuId)),
    );
    return { sessions: rows, options, ready: true, serverNow: Date.now() };
  } catch (e) {
    if (isMissingFlashTable(e))
      return { sessions: [], options: [], ready: false, serverNow: Date.now() };
    throw e;
  }
}
export async function saveFlashAdmin(raw: unknown) {
  const userId = await currentUserId();
  if (!userId) return Result.fail("权限不足");
  return saveFlashSession(getDatabase(), userId, raw);
}

export async function readFlashProductSearch(q: unknown, page: unknown) {
  await requireFlashRead();
  return searchFlashProducts(getDatabase(), q, page);
}
export async function readFlashSkuSearch(productId: unknown, q: unknown, page: unknown) {
  await requireFlashRead();
  return searchFlashSkus(getDatabase(), productId, q, page);
}
export async function readFlashSelection(ids: unknown) {
  await requireFlashRead();
  if (!Array.isArray(ids) || ids.length > 100) return [];
  return selectedFlashSkus(getDatabase(), ids);
}
export async function toggleFlashAdmin(id: unknown, expected: unknown) {
  const userId = await currentUserId();
  if (!userId) return Result.fail("权限不足");
  return setFlashSessionEnabled(getDatabase(), userId, id, expected);
}
