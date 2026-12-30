import type { Locale } from "@/types/common";
import { supportedLocales } from "./locales";

/** Existing human-maintained column is the default Simplified Chinese value.
 * A missing/whitespace translation never replaces that original text. */
export const DEFAULT_CONTENT_LOCALE = "zh-CN" as const satisfies Locale;
export const translationLocales = ["zh-TW", "en", "ar"] as const satisfies readonly Locale[];
export type TranslationLocale = (typeof translationLocales)[number];
export type LocalizedTextTranslations = Partial<Record<TranslationLocale, string>>;
export type LocalizedContentTranslations<Field extends string = string> = Partial<
  Record<TranslationLocale, Partial<Record<Field, string>>>
>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function safeField(value: string) {
  return (
    /^[a-z][a-z0-9_]{0,63}$/i.test(value) &&
    !["__proto__", "prototype", "constructor"].includes(value.toLowerCase())
  );
}
function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Strict locale recognition for stored content. Unlike the UI's parseLocale,
 * unsupported language keys are never treated as zh-CN. */
export function canonicalContentLocale(value: unknown): Locale | undefined {
  if (typeof value !== "string") return;
  return supportedLocales.find((locale) => locale.toLowerCase() === value.trim().toLowerCase());
}

/** Normalize shape and discard empty translations (preserving meaningful
 * whitespace/newlines and the original spelling of nonempty text). */
export function normalizeLocalizedTextTranslations(input: unknown): LocalizedTextTranslations {
  const output: LocalizedTextTranslations = {};
  if (!record(input)) return output;
  for (const [key, value] of Object.entries(input)) {
    const locale = canonicalContentLocale(key);
    if (!locale || locale === DEFAULT_CONTENT_LOCALE || !hasText(value)) continue;
    if (Object.hasOwn(output, locale) && key !== locale) continue;
    output[locale] = value;
  }
  const ordered: LocalizedTextTranslations = {};
  for (const locale of translationLocales)
    if (output[locale] !== undefined) ordered[locale] = output[locale];
  return ordered;
}

export function normalizeLocalizedContentTranslations<Field extends string = string>(
  input: unknown,
  allowedFields?: readonly Field[],
): LocalizedContentTranslations<Field> {
  const output: LocalizedContentTranslations<Field> = {};
  if (!record(input)) return output;
  const allowed = allowedFields && new Set<string>(allowedFields);
  for (const [key, value] of Object.entries(input)) {
    const locale = canonicalContentLocale(key);
    if (!locale || locale === DEFAULT_CONTENT_LOCALE || !record(value)) continue;
    // Group aliases without losing fields; exact canonical key wins on overlap.
    const fields: Partial<Record<Field, string>> = { ...output[locale] };
    for (const [field, text] of Object.entries(value)) {
      if (!safeField(field) || (allowed && !allowed.has(field)) || !hasText(text)) continue;
      if (Object.hasOwn(fields, field) && key !== locale) continue;
      fields[field as Field] = text;
    }
    if (Object.keys(fields).length) output[locale] = fields;
  }
  const ordered: LocalizedContentTranslations<Field> = {};
  for (const locale of translationLocales) {
    const fields = output[locale];
    if (fields)
      ordered[locale] = Object.fromEntries(
        Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      ) as Partial<Record<Field, string>>;
  }
  return ordered;
}

export function equalLocalizedContentTranslations<Field extends string = string>(
  a: unknown,
  b: unknown,
  allowedFields?: readonly Field[],
) {
  return (
    JSON.stringify(normalizeLocalizedContentTranslations(a, allowedFields)) ===
    JSON.stringify(normalizeLocalizedContentTranslations(b, allowedFields))
  );
}

/** Server boundary validation. Missing/empty values are valid; malformed
 * data and unknown locales/fields or over-limit input are rejected, never
 * truncated. Use normalized result only after checking .ok. */
export type LocalizedContentValidation<Field extends string = string> =
  | { ok: true; value: LocalizedContentTranslations<Field> }
  | { ok: false; error: "shape" | "locale" | "field" | "text" | "length" };

export function validateLocalizedContentTranslations<Field extends string>(
  input: unknown,
  allowedFields: readonly Field[],
  maxLengths: Partial<Record<Field, number>> = {},
): LocalizedContentValidation<Field> {
  if (input == null) return { ok: true, value: {} };
  if (!record(input)) return { ok: false, error: "shape" };
  const allowed = new Set<string>(allowedFields);
  const seen = new Set<Locale>();
  for (const [key, value] of Object.entries(input)) {
    const locale = canonicalContentLocale(key);
    if (!locale) return { ok: false, error: "locale" };
    // A duplicate default locale is ignored, never used to replace
    // the canonical base column, and removed on the next normalized save.
    if (locale === DEFAULT_CONTENT_LOCALE) continue;
    if (seen.has(locale)) return { ok: false, error: "locale" };
    seen.add(locale);
    if (!record(value)) return { ok: false, error: "shape" };
    for (const [field, text] of Object.entries(value)) {
      if (!safeField(field) || !allowed.has(field)) return { ok: false, error: "field" };
      // JSON null can explicitly clear an optional translation, equivalent to
      // the blank string emitted while editing. Nothing else is coerced.
      if (text == null) continue;
      if (typeof text !== "string") return { ok: false, error: "text" };
      if (!text.trim()) continue;
      const max = maxLengths[field as Field];
      if (max !== undefined && text.length > max) return { ok: false, error: "length" };
    }
  }
  return { ok: true, value: normalizeLocalizedContentTranslations(input, allowedFields) };
}

/** Adapt one editable field to and from the per-row JSON contract. Updating
 * a field replaces only that field's translations and never other fields. */
export function getLocalizedFieldTranslations<Field extends string>(
  input: LocalizedContentTranslations<Field> | null | undefined,
  field: Field,
): LocalizedTextTranslations {
  const normalized = normalizeLocalizedContentTranslations<Field>(input);
  const output: LocalizedTextTranslations = {};
  for (const locale of translationLocales) {
    const text = normalized[locale]?.[field];
    if (hasText(text)) output[locale] = text;
  }
  return output;
}

export function setLocalizedFieldTranslations<
  Fields extends string,
  Selected extends string = Fields,
>(
  input: LocalizedContentTranslations<Fields> | null | undefined,
  field: Selected,
  values: LocalizedTextTranslations | null | undefined,
): LocalizedContentTranslations<Fields | Selected> {
  type Field = Fields | Selected;
  const output = normalizeLocalizedContentTranslations<Field>(input);
  if (!safeField(field)) return output;
  const next = normalizeLocalizedTextTranslations(values);
  for (const locale of translationLocales) {
    const row: Partial<Record<Field, string>> = { ...output[locale] };
    const text = next[locale];
    if (hasText(text)) row[field] = text;
    else delete row[field];
    if (Object.keys(row).length) output[locale] = row;
    else delete output[locale];
  }
  return normalizeLocalizedContentTranslations<Field>(output);
}

/** Resolve only the requested language. Default/base text is always the
 * fallback; never pick an unrelated third language or perform machine translation. */
export function localizedText(
  base: string | null | undefined,
  translations: unknown,
  locale: string,
): string {
  const canonical = canonicalContentLocale(locale);
  const text =
    canonical &&
    canonical !== DEFAULT_CONTENT_LOCALE &&
    normalizeLocalizedTextTranslations(translations)[canonical];
  return hasText(text) ? text : (base ?? "");
}

export function localizedContent<Field extends string>(
  base: string | null | undefined,
  translations: LocalizedContentTranslations<Field> | null | undefined,
  field: Field,
  locale: string,
): string {
  return localizedText(base, getLocalizedFieldTranslations(translations, field), locale);
}
