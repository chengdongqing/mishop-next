import type { ProductAttributeTranslations, SkuAttribute } from "@/types/product";
import {
  canonicalContentLocale,
  localizedText,
  type LocalizedTextTranslations,
} from "@/i18n/localized-content";
import { supportedLocales } from "@/i18n/locales";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function safeKey(value: string) {
  return !["__proto__", "constructor", "prototype"].includes(value);
}

/** Every translation key must correspond to a current canonical identity. */
export function validateAttributeTranslations(raw: unknown, attributes: readonly SkuAttribute[]) {
  const value: ProductAttributeTranslations = {};
  if (raw == null) return { ok: true as const, value };
  if (!record(raw)) return { ok: false as const };
  const axisValues = Map.groupBy(attributes, (a) => a.name);
  for (const [language, axes] of Object.entries(raw)) {
    const locale = canonicalContentLocale(language);
    if (locale !== language || locale === "zh-CN" || !record(axes)) return { ok: false as const };
    const rows: Record<string, { name?: string; values?: Record<string, string> }> = {};
    for (const [axis, translation] of Object.entries(axes)) {
      if (
        !safeKey(axis) ||
        !axisValues.has(axis) ||
        !record(translation) ||
        Object.keys(translation).some((k) => k !== "name" && k !== "values")
      )
        return { ok: false as const };
      const row: { name?: string; values?: Record<string, string> } = {};
      if (translation.name != null) {
        if (typeof translation.name !== "string" || translation.name.length > 100)
          return { ok: false as const };
        if (translation.name.trim()) row.name = translation.name.trim();
      }
      if (translation.values != null) {
        if (!record(translation.values)) return { ok: false as const };
        const values: Record<string, string> = {};
        for (const [canonical, label] of Object.entries(translation.values)) {
          if (
            !safeKey(canonical) ||
            !axisValues.get(axis)?.some((a) => a.value === canonical) ||
            typeof label !== "string" ||
            label.length > 150
          )
            return { ok: false as const };
          if (label.trim()) values[canonical] = label.trim();
        }
        if (Object.keys(values).length) row.values = values;
      }
      if (Object.keys(row).length) rows[axis] = row;
    }
    if (Object.keys(rows).length) value[locale] = rows;
  }
  return { ok: true as const, value };
}
export function attributeFieldTranslations(
  translations: ProductAttributeTranslations | null | undefined,
  axis: string,
  value?: string,
): LocalizedTextTranslations {
  const result: LocalizedTextTranslations = {};
  if (!safeKey(axis) || (value !== undefined && !safeKey(value))) return result;
  for (const locale of supportedLocales) {
    if (locale === "zh-CN") continue;
    const axes = translations?.[locale];
    const row = axes && Object.hasOwn(axes, axis) ? axes[axis] : undefined;
    const text =
      value === undefined
        ? row?.name
        : row?.values && Object.hasOwn(row.values, value)
          ? row.values[value]
          : undefined;
    if (typeof text === "string" && text.trim()) result[locale] = text;
  }
  return result;
}
export function setAttributeFieldTranslations(
  translations: ProductAttributeTranslations | null | undefined,
  axis: string,
  values: LocalizedTextTranslations,
  canonical?: string,
): ProductAttributeTranslations {
  if (!safeKey(axis) || (canonical !== undefined && !safeKey(canonical))) return translations ?? {};
  const result = structuredClone(translations ?? {});
  for (const locale of supportedLocales) {
    if (locale === "zh-CN") continue;
    const text = values[locale];
    const axes = result[locale] ?? {};
    const row = Object.hasOwn(axes, axis) ? axes[axis] : {};
    if (canonical === undefined) {
      if (text?.trim()) row.name = text;
      else delete row.name;
    } else {
      const map = row.values ?? {};
      if (text?.trim()) map[canonical] = text;
      else delete map[canonical];
      if (Object.keys(map).length) row.values = map;
      else delete row.values;
    }
    if (Object.keys(row).length) axes[axis] = row;
    else delete axes[axis];
    if (Object.keys(axes).length) result[locale] = axes;
    else delete result[locale];
  }
  return result;
}
export function localizedAttributeName(
  axis: string,
  translations: ProductAttributeTranslations | null | undefined,
  locale: string,
) {
  return localizedText(axis, attributeFieldTranslations(translations, axis), locale);
}
export function localizedAttributeValue(
  axis: string,
  value: string,
  translations: ProductAttributeTranslations | null | undefined,
  locale: string,
) {
  return localizedText(value, attributeFieldTranslations(translations, axis, value), locale);
}
/** A canonical axis rename moves its authored labels and value dictionary together. */
export function renameAttributeAxis(
  translations: ProductAttributeTranslations,
  previous: string,
  next: string,
): ProductAttributeTranslations {
  if (previous === next || !safeKey(previous) || !safeKey(next)) return translations;
  const copy = structuredClone(translations);
  for (const locale of supportedLocales) {
    const axes = copy[locale];
    if (!axes || !Object.hasOwn(axes, previous)) continue;
    const old = axes[previous];
    if (!Object.hasOwn(axes, next)) axes[next] = old;
    delete axes[previous];
  }
  return copy;
}
/** Attribute rename/removal prunes obsolete mappings but preserves every still-valid axis/value. */
export function pruneAttributeTranslations(
  translations: ProductAttributeTranslations | null | undefined,
  attributes: readonly SkuAttribute[],
): ProductAttributeTranslations {
  const next: ProductAttributeTranslations = {};
  for (const axis of new Set(attributes.map((a) => a.name))) {
    const axisValues = attributeFieldTranslations(translations, axis);
    Object.assign(next, setAttributeFieldTranslations(next, axis, axisValues));
    for (const value of new Set(attributes.filter((a) => a.name === axis).map((a) => a.value))) {
      Object.assign(
        next,
        setAttributeFieldTranslations(
          next,
          axis,
          attributeFieldTranslations(translations, axis, value),
          value,
        ),
      );
    }
  }
  return next;
}
