import {
  normalizeLocalizedContentTranslations,
  translationLocales,
} from "@/i18n/localized-content";
import type { SearchDocument } from "./search-engine";

export type CatalogSearchSource = {
  id: number;
  name: string;
  slug: string | null;
  description: string | null;
  categoryId: number;
  translations?: unknown;
  attributeTranslations?: unknown;
};
export type CatalogSearchCategory = {
  id: number;
  name: string;
  parentId: number;
  translations?: unknown;
};
export type MutableSearchDocument = SearchDocument & {
  skuNames: string[];
  skuIds: number[];
  attributes: string[];
  categories: string[];
  labels: string[];
};

function translations(raw: unknown, field: "name" | "description") {
  const normalized = normalizeLocalizedContentTranslations(raw, [field]);
  return [
    ...new Set(
      translationLocales.flatMap((locale) => {
        const text = normalized[locale]?.[field];
        return text ? [text] : [];
      }),
    ),
  ];
}
function named(row: { name: string; translations?: unknown } | undefined) {
  return row ? [...new Set([row.name, ...translations(row.translations, "name")])] : [];
}
function own(raw: unknown, key: string): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Object.hasOwn(raw, key)) return;
  return (raw as Record<string, unknown>)[key];
}
function text(value: unknown): string[] {
  return typeof value === "string" && value.trim() ? [value] : [];
}

/** One product identity, with all merchant-maintained language aliases in the
 * same weighted document. Do not treat stale dictionary keys for removed SKU
 * options as searchable; resolve translations only against existing values. */
export function makeSearchDocument(
  source: CatalogSearchSource,
  category?: CatalogSearchCategory,
  parent?: CatalogSearchCategory,
): MutableSearchDocument {
  return {
    id: source.id,
    name: source.name,
    slug: source.slug,
    description: source.description,
    nameAliases: translations(source.translations, "name").filter((name) => name !== source.name),
    descriptionAliases: translations(source.translations, "description").filter(
      (description) => description !== source.description,
    ),
    skuNames: [],
    skuIds: [],
    attributes: [],
    categories: [...named(category), ...named(parent)],
    labels: [],
  };
}

export function addSearchSku(
  doc: MutableSearchDocument,
  source: CatalogSearchSource,
  sku: {
    id: number;
    name: string;
    translations?: unknown;
    attributes: unknown;
  },
) {
  doc.skuIds.push(sku.id);
  doc.skuNames.push(...named(sku));
  if (!Array.isArray(sku.attributes)) return;
  for (const attribute of sku.attributes) {
    if (typeof attribute?.name !== "string" || typeof attribute?.value !== "string") continue;
    const { name, value } = attribute;
    doc.attributes.push(name, value);
    for (const locale of translationLocales) {
      const axis = own(own(source.attributeTranslations, locale), name);
      doc.attributes.push(...text(own(axis, "name")), ...text(own(own(axis, "values"), value)));
    }
  }
}
export function addSearchLabel(
  doc: MutableSearchDocument,
  label: { name: string; translations?: unknown },
) {
  doc.labels.push(...named(label));
}
