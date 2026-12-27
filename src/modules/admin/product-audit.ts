import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { products, catalogEditEvents, publicationEvents, users } from "@/lib/schema";
import { and, asc, desc, eq, sql } from "drizzle-orm";

/** The caller has already authorized access through getEditor. Do not infer
 * historical actors or status changes from the product's update timestamp. */
export async function readProductAudit(id: number) {
  const db = getDatabase();
  const change = (enabled: boolean) =>
    db
      .select({
        time: publicationEvents.createdAt,
        actorId: publicationEvents.actorId,
        actorName: users.name,
      })
      .from(publicationEvents)
      .leftJoin(users, eq(publicationEvents.actorId, users.id))
      .where(and(eq(publicationEvents.productId, id), eq(publicationEvents.enabled, enabled)))
      .orderBy(desc(publicationEvents.id))
      .limit(1);
  const [[product], [creator], [published], [unpublished]] = await Promise.all([
    db.select({ time: products.createdAt }).from(products).where(eq(products.id, id)).limit(1),
    db
      .select({ actorId: catalogEditEvents.actorId, actorName: users.name })
      .from(catalogEditEvents)
      .leftJoin(users, eq(catalogEditEvents.actorId, users.id))
      .where(
        and(
          eq(catalogEditEvents.productId, id),
          sql`json_unquote(json_extract(${catalogEditEvents.beforeData}, '$.created')) = 'false'`,
        ),
      )
      .orderBy(asc(catalogEditEvents.id))
      .limit(1),
    change(true),
    change(false),
  ]);
  return {
    createdAt: product?.time ?? null,
    creator: creator ?? null,
    published: published ?? null,
    unpublished: unpublished ?? null,
  };
}
