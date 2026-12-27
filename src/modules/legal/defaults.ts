import { termsContent } from "@/i18n/shop/legal-terms";
import { privacyContent } from "@/i18n/shop/legal-privacy";
import { helpContent } from "@/i18n/shop/legal-help";
export const legalKinds = ["terms", "privacy", "help"] as const;
export const legalLocales = ["zh-CN", "zh-TW", "en", "ar"] as const;
export type LegalKind = (typeof legalKinds)[number];
export type LegalLocale = (typeof legalLocales)[number];
export type LegalContent = Record<
  LegalLocale,
  {
    readonly title: string;
    readonly intro: string;
    readonly sections: readonly {
      readonly id: string;
      readonly title: string;
      readonly body: readonly string[];
    }[];
  }
>;
const contents: Record<LegalKind, LegalContent> = {
  terms: termsContent,
  privacy: privacyContent,
  help: helpContent,
};
export const defaultDate = "2026-12-26";
export function legalLocale(locale: string): LegalLocale {
  return legalLocales.includes(locale as LegalLocale) ? (locale as LegalLocale) : "en";
}
function text(value: string) {
  // Preserve the original literal content when converting to Markdown.
  return value
    .replace(/[\\`*_[\]<>#]/g, "\\$&")
    .replace(/^([+-])\s/g, "\\$&")
    .replace(/^(\d+)\.\s/g, "$1\\. ");
}
export function defaultLegalMarkdown(kind: LegalKind, locale: LegalLocale) {
  const doc = contents[kind][locale];
  const chunks = [`# ${text(doc.title)}`, text(doc.intro)];
  for (const s of doc.sections) {
    chunks.push(
      `${s.id.startsWith("account-") && !s.id.includes("recovery") ? "###" : "##"} ${text(s.title)}`,
    );
    chunks.push(...s.body.map(text));
  }
  return chunks.join("\n\n") + "\n";
}
export function legalHeadingIds(kind: LegalKind, locale: LegalLocale) {
  return Object.fromEntries(
    contents[kind][locale].sections.map((section) => [text(section.title), section.id]),
  );
}
export type LegalDocumentRecord = {
  kind: LegalKind;
  locale: LegalLocale;
  markdown: string;
  revision: number;
  updatedAt: string;
  headingIds: Record<string, string>;
};
export function defaultLegalRecord(kind: LegalKind, locale: LegalLocale): LegalDocumentRecord {
  return {
    kind,
    locale,
    markdown: defaultLegalMarkdown(kind, locale),
    revision: 0,
    updatedAt: defaultDate,
    headingIds: legalHeadingIds(kind, locale),
  };
}
export function allDefaultLegalRecords() {
  return legalKinds.flatMap((kind) =>
    legalLocales.map((locale) => defaultLegalRecord(kind, locale)),
  );
}
export function metadataFromMarkdown(markdown: string) {
  const plain = (s: string) =>
    s
      .replace(/\\([\\`*_[\]<>#])/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`]/g, "")
      .trim();
  const [heading, ...rest] = markdown.trim().split("\n");
  return {
    title: plain(heading.replace(/^#\s+/, "")).slice(0, 180),
    description: plain(rest.find((line) => line.trim() && !line.startsWith("#")) ?? "").slice(
      0,
      320,
    ),
  };
}
