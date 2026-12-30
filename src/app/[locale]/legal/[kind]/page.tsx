import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { parseLocale } from "@/i18n/locales";
import { legalKinds, type LegalKind } from "@/modules/legal/defaults";
import LegalDocument, { legalMetadata } from "@/app/legal/document";
// Invalidate only after a committed relevant content mutation.
export const revalidate = false;
export const dynamicParams = false;
export function generateStaticParams() {
  return legalKinds.map((kind) => ({ kind }));
}
type Props = { params: Promise<{ locale: string; kind: string }> };
async function selection(params: Props["params"]) {
  const { locale, kind } = await params;
  if (!legalKinds.includes(kind as LegalKind)) notFound();
  setRequestLocale(parseLocale(locale));
  return { locale: parseLocale(locale), kind: kind as LegalKind };
}
export async function generateMetadata({ params }: Props) {
  const { kind, locale } = await selection(params);
  return legalMetadata(kind, locale);
}
export default async function LocalizedLegal({ params }: Props) {
  const { kind, locale } = await selection(params);
  return <LegalDocument kind={kind} locale={locale} />;
}
