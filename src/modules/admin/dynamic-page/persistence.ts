import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDatabase, type Transaction, type Database } from "@/infrastructure/database";
import {
  adminReaders,
  dynamicProductPages as pages,
  dynamicProductPageBindings as bindings,
  products,
} from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import {
  dynamicDraftInput,
  type DynamicDraftError,
  type DynamicDraftResult,
  type DynamicPagePayload,
  type StoredDynamicPageDraft,
  type DynamicLibrary,
  type DynamicPageSummary,
} from "./contracts";

import { validDynamicPageId as isDynamicPageId } from "@/modules/products/presentation";
import { dynamicCatalogQuery, type DynamicCatalogPage } from "./catalog-contract";
const fail = (error: DynamicDraftError) => ({ ok: false, error }) as const;
const validProduct = (id: number) => Number.isSafeInteger(id) && id > 0 && id < 2147483648;
function unavailable(error: unknown): DynamicDraftError {
  let issue: unknown = error;
  for (let i = 0; issue && typeof issue === "object" && i < 6; i++) {
    const e = issue as { code?: string; message?: string; sqlMessage?: string; cause?: unknown };
    if (
      e.code === "ER_NO_SUCH_TABLE" &&
      /dynamic_product_page(?:s|_bindings)/i.test(e.sqlMessage ?? e.message ?? "")
    )
      return "not_configured";
    if (e.code === "ER_DUP_ENTRY") return "conflict";
    if (e.code === "ER_ROW_IS_REFERENCED_2") return "referenced";
    issue = e.cause;
  }
  return "unavailable";
}
const referenceExpression = sql<number>`(select count(*) from products p where p.detail_template=concat('dynamic:',dynamic_product_pages.id) OR exists(select 1 from dynamic_product_page_bindings b where b.page_id=dynamic_product_pages.id and b.product_id=p.id))`;
const metadata = {
  id: pages.id,
  name: pages.draftName,
  format: pages.draftFormat,
  revision: pages.draftRevision,
  published: sql<number>`${pages.publishedData} IS NOT NULL`,
  references: referenceExpression,
};
const dataFields = {
  id: pages.id,
  revision: pages.draftRevision,
  payload: pages.draftData,
  published: sql<number>`${pages.publishedData} IS NOT NULL`,
};
type Stored = { id: number; revision: number; payload: DynamicPagePayload; published: number };
const view = (row: Stored, references: number): StoredDynamicPageDraft => ({
  id: row.id,
  revision: row.revision,
  ...row.payload,
  published: Number(row.published) > 0,
  references: Number(references),
});
async function allowed(db: Database | Transaction, actor: number, lock = false) {
  const query = db
    .select({ read: adminReaders.canReadCatalog, edit: adminReaders.canEditCatalog })
    .from(adminReaders)
    .where(eq(adminReaders.userId, actor));
  const [grant] = lock ? await query.for("share") : await query;
  return !!grant?.read && !!grant.edit;
}
async function productExists(db: Database | Transaction, id: number, lock = false) {
  const query = db.select({ id: products.id }).from(products).where(eq(products.id, id));
  const [product] = lock ? await query.for("update") : await query;
  return !!product;
}
async function referenceCount(db: Database | Transaction, pageId: number) {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(products)
    .where(
      sql`${products.detailTemplate}=${"dynamic:" + pageId} OR exists(select 1 from ${bindings} where ${bindings.pageId}=${pageId} and ${bindings.productId}=${products.id})`,
    );
  return Number(row?.n ?? 0);
}
async function bind(tx: Transaction, productId: number, pageId: number, actor: number) {
  await tx
    .insert(bindings)
    .values({ productId, slot: "__draft", pageId, updatedBy: actor })
    .onDuplicateKeyUpdate({ set: { pageId, updatedBy: actor } });
}
function summary(row: {
  id: number;
  name: string;
  format: DynamicPagePayload["format"];
  revision: number;
  published: number;
  references: number;
}): DynamicPageSummary {
  return { ...row, published: Number(row.published) > 0, references: Number(row.references) };
}
export async function readStoredDynamicCatalogPages(
  input: unknown = {},
  publishedOnly = false,
): Promise<DynamicDraftResult<DynamicCatalogPage<DynamicPageSummary>>> {
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  const parsed = dynamicCatalogQuery.safeParse(input);
  if (!parsed.success || typeof publishedOnly !== "boolean") return fail("invalid");
  const { page, pageSize, search } = parsed.data;
  try {
    const db = getDatabase();
    if (!(await allowed(db, actor))) return fail("forbidden");
    return await db.transaction(async (tx) => {
      const filter = and(
        publishedOnly ? sql`${pages.publishedData} IS NOT NULL` : undefined,
        search ? sql`locate(${search},${pages.draftName})>0` : undefined,
      );
      const [count] = await tx
        .select({ n: sql<number>`count(*)` })
        .from(pages)
        .where(filter);
      const total = Number(count?.n ?? 0),
        actual = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
      const rows = await tx
        .select(metadata)
        .from(pages)
        .where(filter)
        .orderBy(desc(pages.updatedAt), asc(pages.id))
        .limit(pageSize)
        .offset((actual - 1) * pageSize);
      return {
        ok: true as const,
        data: { items: rows.map(summary), total, page: actual, pageSize },
      };
    });
  } catch (error) {
    return fail(unavailable(error));
  }
}
export async function readStoredDynamicPageSummary(
  id: number,
): Promise<DynamicDraftResult<DynamicPageSummary>> {
  if (!isDynamicPageId(id)) return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  try {
    const db = getDatabase();
    if (!(await allowed(db, actor))) return fail("forbidden");
    const [row] = await db.select(metadata).from(pages).where(eq(pages.id, id));
    return row ? { ok: true, data: summary(row) } : fail("invalid");
  } catch (error) {
    return fail(unavailable(error));
  }
}
export async function readStoredDynamicLibrary(
  productId?: number,
): Promise<DynamicDraftResult<DynamicLibrary>> {
  if (productId !== undefined && !validProduct(productId)) return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  try {
    const db = getDatabase();
    if (!(await allowed(db, actor))) return fail("forbidden");
    if (productId !== undefined && !(await productExists(db, productId)))
      return fail("missing_product");
    const rows = await db
      .select(metadata)
      .from(pages)
      .orderBy(desc(pages.updatedAt), desc(pages.id))
      .limit(10);
    let selected: number | null = null;
    if (productId !== undefined) {
      const [row] = await db
        .select({ id: bindings.pageId })
        .from(bindings)
        .where(and(eq(bindings.productId, productId), eq(bindings.slot, "__draft")));
      selected = row?.id ?? null;
      // A bound item outside the initial summary window must remain selectable.
      if (selected && !rows.some((item) => item.id === selected)) {
        const [bound] = await db.select(metadata).from(pages).where(eq(pages.id, selected));
        if (bound) rows.unshift(bound);
      }
    }
    return { ok: true, data: { items: rows.map(summary), selected } };
  } catch (error) {
    return fail(unavailable(error));
  }
}
export async function readStoredDynamicPage(
  id: number,
): Promise<DynamicDraftResult<StoredDynamicPageDraft>> {
  if (!isDynamicPageId(id)) return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  try {
    const db = getDatabase();
    if (!(await allowed(db, actor))) return fail("forbidden");
    const [row] = await db.select(dataFields).from(pages).where(eq(pages.id, id));
    if (!row) return fail("invalid");
    return { ok: true, data: view(row, await referenceCount(db, id)) };
  } catch (error) {
    return fail(unavailable(error));
  }
}
/** Saving produces the only externally usable snapshot. Publish
 * permission is required; failed verification never replaces data. */
async function maySaveUsablePage(db: Database | Transaction, actor: number, lock = false) {
  const query = db
    .select({
      read: adminReaders.canReadCatalog,
      edit: adminReaders.canEditCatalog,
      publish: adminReaders.canPublish,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, actor));
  const [grant] = lock ? await query.for("share") : await query;
  return !!grant?.read && !!grant.edit && !!grant.publish;
}
function samePayload(a: DynamicPagePayload | null, b: DynamicPagePayload) {
  return (
    !!a &&
    a.name === b.name &&
    a.format === b.format &&
    a.source === b.source &&
    a.customCss === b.customCss &&
    a.tailwind === b.tailwind &&
    a.artifact?.js === b.artifact?.js &&
    a.artifact?.css === b.artifact?.css &&
    a.artifact?.html === b.artifact?.html
  );
}
async function invalidateBoundPages(db: Database, id: number) {
  const [bound] = await db
    .select({ n: sql<number>`count(*)` })
    .from(products)
    .where(
      sql`${products.detailTemplate}=${"dynamic:" + id} OR exists(select 1 from ${bindings} where ${bindings.pageId}=${id} and ${bindings.productId}=${products.id} and ${bindings.slot}<>'__draft')`,
    );
  if (Number(bound?.n) > 0)
    (await import("@/modules/storefront/product-revalidation")).revalidateProductPresentation();
}
export async function saveStoredDynamicPage(
  productId: number | undefined,
  input: unknown,
): Promise<DynamicDraftResult<StoredDynamicPageDraft>> {
  if (productId !== undefined && !validProduct(productId)) return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  const parsed = dynamicDraftInput.safeParse(input);
  if (!parsed.success) return fail("invalid");
  const { id, revision, ...payload } = parsed.data;
  try {
    const db = getDatabase();
    if (!(await maySaveUsablePage(db, actor))) return fail("forbidden");
    if (id !== undefined) {
      const [before] = await db
        .select({ revision: pages.draftRevision })
        .from(pages)
        .where(eq(pages.id, id));
      if (!before || revision !== before.revision) return fail("conflict");
    } else {
      // Detect an unapplied schema before doing the potentially expensive build verification.
      await db.select({ id: pages.id }).from(pages).limit(1);
    }
    const { verifyDynamicArtifact } = await import("./publication");
    if (!(await verifyDynamicArtifact(payload))) return fail("invalid");
    const committed = await db.transaction(async (tx) => {
      if (!(await maySaveUsablePage(tx, actor, true))) return fail("forbidden");
      const row =
        id === undefined
          ? undefined
          : (
              await tx
                .select({ ...dataFields, snapshot: pages.publishedData })
                .from(pages)
                .where(eq(pages.id, id))
                .for("update")
            )[0];
      if (productId !== undefined && !(await productExists(tx, productId, true)))
        return fail("missing_product");
      if (id !== undefined) {
        if (!row || revision !== row.revision || row.revision >= 2147483646)
          return fail("conflict");
        const changed = !samePayload(row.snapshot, payload);
        await tx
          .update(pages)
          .set({
            draftName: payload.name,
            draftFormat: payload.format,
            draftData: payload,
            draftRevision: row.revision + 1,
            updatedBy: actor,
            ...(changed
              ? { publishedData: payload, publishedAt: new Date(), publishedBy: actor }
              : {}),
          })
          .where(eq(pages.id, id));
        if (productId !== undefined) await bind(tx, productId, id, actor);
        return {
          ok: true as const,
          data: view(
            { id, revision: row.revision + 1, payload, published: 1 },
            await referenceCount(tx, id),
          ),
          changed,
        };
      }
      if (revision !== undefined) return fail("conflict");
      const [inserted] = await tx
        .insert(pages)
        .values({
          draftName: payload.name,
          draftFormat: payload.format,
          draftData: payload,
          publishedData: payload,
          publishedAt: new Date(),
          publishedBy: actor,
          updatedBy: actor,
        })
        .$returningId();
      const newId = inserted?.id;
      if (!isDynamicPageId(newId)) throw Error("Invalid autoincrement resource id");
      if (productId !== undefined) await bind(tx, productId, newId, actor);
      return {
        ok: true as const,
        data: view(
          { id: newId, revision: 1, payload, published: 1 },
          await referenceCount(tx, newId),
        ),
        changed: true,
      };
    });
    if (committed.ok && committed.changed) await invalidateBoundPages(db, committed.data.id);
    return committed.ok ? { ok: true, data: committed.data } : committed;
  } catch (error) {
    return fail(unavailable(error));
  }
}
export async function bindStoredDynamicPage(
  productId: number,
  pageId: number | null,
): Promise<DynamicDraftResult<number | null>> {
  if (!validProduct(productId) || (pageId !== null && !isDynamicPageId(pageId)))
    return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  try {
    return await getDatabase().transaction(async (tx) => {
      if (!(await allowed(tx, actor, true))) return fail("forbidden");
      if (pageId) {
        const [page] = await tx
          .select({ id: pages.id })
          .from(pages)
          .where(eq(pages.id, pageId))
          .for("update");
        if (!page) return fail("invalid");
      }
      if (!(await productExists(tx, productId, true))) return fail("missing_product");
      if (pageId) await bind(tx, productId, pageId, actor);
      else
        await tx
          .delete(bindings)
          .where(and(eq(bindings.productId, productId), eq(bindings.slot, "__draft")));
      return { ok: true as const, data: pageId };
    });
  } catch (error) {
    return fail(unavailable(error));
  }
}
export async function deleteStoredDynamicPage(
  id: number,
  revision: number,
): Promise<DynamicDraftResult<number>> {
  if (!isDynamicPageId(id) || !Number.isSafeInteger(revision) || revision < 1)
    return fail("invalid");
  const actor = await currentUserId();
  if (!actor) return fail("forbidden");
  try {
    return await getDatabase().transaction(async (tx) => {
      if (!(await allowed(tx, actor, true))) return fail("forbidden");
      const [row] = await tx
        .select({
          id: pages.id,
          revision: pages.draftRevision,
          published: sql<number>`${pages.publishedData} IS NOT NULL`,
        })
        .from(pages)
        .where(eq(pages.id, id))
        .for("update");
      if (!row || row.revision !== revision) return fail("conflict");
      if ((await referenceCount(tx, id)) > 0) return fail("referenced");
      if (Number(row.published) > 0) {
        const [grant] = await tx
          .select({ publish: adminReaders.canPublish })
          .from(adminReaders)
          .where(eq(adminReaders.userId, actor))
          .for("share");
        if (!grant?.publish) return fail("forbidden");
      }
      await tx.delete(pages).where(eq(pages.id, id));
      return { ok: true as const, data: id };
    });
  } catch (error) {
    return fail(unavailable(error));
  }
}
