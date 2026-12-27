import { getDatabase, type Transaction } from "@/infrastructure/database";
import { legalDocuments, adminReaders, contentEditEvents } from "@/lib/schema";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  allDefaultLegalRecords,
  defaultLegalRecord,
  legalHeadingIds,
  legalKinds,
  legalLocales,
  type LegalKind,
  type LegalLocale,
  type LegalDocumentRecord,
} from "./defaults";
function errorCode(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  for (const value of [error, cause]) {
    if (value && typeof value === "object" && "code" in value && typeof value.code === "string")
      return value.code;
  }
}
function mapped(row: typeof legalDocuments.$inferSelect): LegalDocumentRecord {
  return {
    kind: row.kind as LegalKind,
    locale: row.locale as LegalLocale,
    markdown: row.markdown,
    revision: row.revision,
    updatedAt: row.updatedAt.toISOString().slice(0, 10),
    headingIds: legalHeadingIds(row.kind as LegalKind, row.locale as LegalLocale),
  };
}
export async function readLegalDocument(kind: LegalKind, locale: LegalLocale) {
  try {
    const [row] = await getDatabase()
      .select()
      .from(legalDocuments)
      .where(and(eq(legalDocuments.kind, kind), eq(legalDocuments.locale, locale)))
      .limit(1);
    return row ? mapped(row) : defaultLegalRecord(kind, locale);
  } catch (error) {
    if (errorCode(error) === "ER_NO_SUCH_TABLE") return defaultLegalRecord(kind, locale);
    throw error;
  }
}
export async function readLegalDocuments() {
  const records = allDefaultLegalRecords();
  try {
    const rows = await getDatabase().select().from(legalDocuments);
    return {
      available: true,
      records: records.map((record) => {
        const row = rows.find((row) => row.kind === record.kind && row.locale === record.locale);
        return row ? mapped(row) : record;
      }),
    };
  } catch (error) {
    if (errorCode(error) === "ER_NO_SUCH_TABLE") return { available: false, records };
    throw error;
  }
}
export async function seedLegalDocuments(tx: Transaction) {
  // A deliberate no-op on duplicate preserves previously edited documents.
  await tx
    .insert(legalDocuments)
    .values(
      allDefaultLegalRecords().map((row) => ({
        kind: row.kind,
        locale: row.locale,
        markdown: row.markdown,
        updatedAt: new Date(row.updatedAt + "T00:00:00Z"),
      })),
    )
    .onDuplicateKeyUpdate({ set: { id: sql`${legalDocuments.id}` } });
}
const saveSchema = z.object({
  kind: z.enum(legalKinds),
  locale: z.enum(legalLocales),
  expectedRevision: z.number().int().min(0).max(2147483646),
  markdown: z
    .string()
    .trim()
    .min(3)
    .max(100000)
    .refine((value) => /^# [^\r\n]+\r?\n/.test(value)),
});
export type LegalSaveInput = z.infer<typeof saveSchema>;
export type LegalSaveResult =
  | { ok: true; record: LegalDocumentRecord }
  | { ok: false; reason: "invalid" | "forbidden" | "conflict" | "migration" | "failed" };
export async function saveLegalDocument(
  actorId: number | null,
  input: unknown,
): Promise<LegalSaveResult> {
  if (!actorId) return { ok: false, reason: "forbidden" };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const d = parsed.data;
  try {
    return await getDatabase().transaction(async (tx) => {
      const [grant] = await tx
        .select({ allowed: adminReaders.canManageContent })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actorId))
        .for("share");
      if (!grant?.allowed) return { ok: false, reason: "forbidden" } as const;
      const condition = and(eq(legalDocuments.kind, d.kind), eq(legalDocuments.locale, d.locale));
      const [current] = await tx.select().from(legalDocuments).where(condition).for("update");
      if ((current?.revision ?? 0) !== d.expectedRevision)
        return { ok: false, reason: "conflict" } as const;
      const before = current ? mapped(current) : defaultLegalRecord(d.kind, d.locale);
      if (before.markdown.trim() === d.markdown && current)
        return { ok: true, record: before } as const;
      const now = new Date(),
        revision = d.expectedRevision + 1;
      let id = current?.id;
      if (current) {
        const [updated] = await tx
          .update(legalDocuments)
          .set({ markdown: d.markdown, revision, updatedAt: now, updatedBy: actorId })
          .where(
            and(eq(legalDocuments.id, current.id), eq(legalDocuments.revision, d.expectedRevision)),
          );
        if (!updated.affectedRows) return { ok: false, reason: "conflict" } as const;
      } else {
        const [inserted] = await tx
          .insert(legalDocuments)
          .values({
            kind: d.kind,
            locale: d.locale,
            markdown: d.markdown,
            revision,
            updatedAt: now,
            updatedBy: actorId,
          })
          .$returningId();
        id = inserted.id;
      }
      const after: LegalDocumentRecord = {
        kind: d.kind,
        locale: d.locale,
        markdown: d.markdown,
        revision,
        updatedAt: now.toISOString().slice(0, 10),
        headingIds: legalHeadingIds(d.kind, d.locale),
      };
      await tx.insert(contentEditEvents).values({
        actorId,
        resource: "legal_document",
        resourceId: id!,
        beforeData: before,
        afterData: after,
      });
      return { ok: true, record: after } as const;
    });
  } catch (error) {
    const code = errorCode(error);
    return {
      ok: false,
      reason:
        code === "ER_DUP_ENTRY" || code === "ER_LOCK_DEADLOCK"
          ? "conflict"
          : code === "ER_NO_SUCH_TABLE"
            ? "migration"
            : "failed",
    };
  }
}
