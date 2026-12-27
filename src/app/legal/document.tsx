import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import {
  legalLocale,
  legalLocales,
  metadataFromMarkdown,
  type LegalKind,
} from "@/modules/legal/defaults";
import { PUBLIC_TAGS, publicData } from "@/modules/storefront/public-cache";
import { readLegalDocument } from "@/modules/legal/repository";
import LegalMarkdown from "@/modules/legal/markdown";
export type { LegalContent } from "@/modules/legal/defaults";
async function selectedLocale(explicit?: unknown) {
  return typeof explicit === "string" &&
    legalLocales.includes(explicit as (typeof legalLocales)[number])
    ? legalLocale(explicit)
    : legalLocale(await getLocale());
}
async function publicLegal(kind: LegalKind, explicit?: unknown) {
  const locale = await selectedLocale(explicit);
  return publicData(["legal", kind, locale], [PUBLIC_TAGS.legal(kind, locale)], () =>
    readLegalDocument(kind, locale),
  );
}
export async function legalMetadata(kind: LegalKind, explicit?: unknown): Promise<Metadata> {
  const record = await publicLegal(kind, explicit);
  return metadataFromMarkdown(record.markdown);
}
export default async function LegalDocument({
  kind,
  locale,
}: {
  kind: LegalKind;
  locale?: unknown;
}) {
  const record = await publicLegal(kind, locale);
  return <LegalMarkdown record={record} />;
}
