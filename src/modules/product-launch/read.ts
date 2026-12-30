import { localizedContent } from "@/i18n/localized-content";
import type { Locale } from "@/types/common";
import type { Database } from "@/infrastructure/database";
import { products } from "@/lib/schema";
import { and, eq, sql } from "drizzle-orm";
import { launchFields, launchTime } from "./policy";
export type PublicLaunch = { startsAt: number; serverNow: number; status: "scheduled" | "paused" };
export type LaunchCard = PublicLaunch & {
  id: number;
  slug: string | null;
  name: string;
  pictureUrl: string;
};
const clock = sql<number>`TIMESTAMPDIFF(MICROSECOND,'1970-01-01 00:00:00',UTC_TIMESTAMP(3))/1000`;
export async function readProductLaunch(db: Database, id: number): Promise<PublicLaunch | null> {
  const [row] = await db
    .select({ ...launchFields, serverNow: clock })
    .from(products)
    .where(and(eq(products.id, id), eq(products.enabled, true)));
  if (!row?.launchStatus) return null;
  const startsAt = launchTime(row.launchStartsAt);
  return {
    startsAt: Number.isFinite(startsAt) ? startsAt : 0,
    status: Number.isFinite(startsAt) ? row.launchStatus : "paused",
    serverNow: Number(row.serverNow),
  };
}
async function readRawLaunchCards(db: Database) {
  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      translations: products.translations,
      pictureUrl: products.pictureUrl,
      ...launchFields,
      serverNow: clock,
    })
    .from(products)
    .where(
      and(
        eq(products.enabled, true),
        eq(products.launchStatus, "scheduled"),
        sql`${products.launchStartsAt}>UTC_TIMESTAMP(3)-INTERVAL 1 DAY`,
      ),
    )
    .orderBy(products.launchStartsAt, products.id)
    .limit(20);
  return rows
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      translations: r.translations,
      pictureUrl: r.pictureUrl,
      startsAt: launchTime(r.launchStartsAt),
      serverNow: Number(r.serverNow),
      status: "scheduled" as const,
    }))
    .filter((r) => Number.isFinite(r.startsAt));
}
export async function readLaunchCards(
  db: Database,
  locale: Locale = "zh-CN",
): Promise<LaunchCard[]> {
  return (await readRawLaunchCards(db)).map(({ translations, ...row }) => ({
    ...row,
    name: localizedContent(row.name, translations, "name", locale),
  }));
}
type HomeRead = {
  db: Database;
  at: number;
  receivedAt: number | null;
  promise: ReturnType<typeof readRawLaunchCards>;
};
let home: HomeRead | undefined;
export async function cachedLaunchCards(db: Database, locale: Locale = "zh-CN") {
  const now = Date.now();
  if (!home || home.db !== db || (home.receivedAt !== null && now - home.at >= 1000)) {
    const current: HomeRead = { db, at: now, receivedAt: null, promise: Promise.resolve([]) };
    current.promise = readRawLaunchCards(db)
      .then((rows) => {
        current.receivedAt = Date.now();
        return rows;
      })
      .catch((e) => {
        if (home === current) home = undefined;
        throw e;
      });
    home = current;
  }
  const current = home;
  const rows = await current.promise;
  return rows.map(({ translations, ...r }) => ({
    ...r,
    name: localizedContent(r.name, translations, "name", locale),
    serverNow: r.serverNow + Math.max(0, Date.now() - (current.receivedAt ?? current.at)),
  }));
}
