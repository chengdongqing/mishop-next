import type { ProductAttributeTranslations, ProductNameTranslations } from "@/types/product";
import { supportedLocales } from "@/i18n/locales";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
} from "@/i18n/localized-content";
import { attributeFieldTranslations } from "./localization";

type NameRow = {
  key: string;
  name: string;
  values: string[];
  translations?: ProductNameTranslations;
};
type NameDraft<Row extends NameRow> = {
  axes: string[];
  rows: Row[];
  attributeTranslations: ProductAttributeTranslations;
};

function attributes(axes: string[], values: string[]) {
  return axes.map((name, index) => ({ name: name.trim(), value: values[index]?.trim() ?? "" }));
}

function complete(axes: string[], values: string[]) {
  return (
    axes.length > 0 &&
    axes.length === values.length &&
    attributes(axes, values).every(({ name, value }) => !!name && !!value)
  );
}

/** Follow the Xiaomi catalog naming convention: concatenate canonical values
 * in axis order. Do not silently truncate, which could make names collide. */
export function variantShortName(values: string[]) {
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .join(" ");
}

function localizedName(
  axes: string[],
  values: string[],
  translations: ProductAttributeTranslations,
  locale: Exclude<(typeof supportedLocales)[number], "zh-CN">,
) {
  let explicitlyTranslated = false;
  let fullyTranslated = complete(axes, values);
  const name = attributes(axes, values)
    .map(({ name, value }) => {
      const text = attributeFieldTranslations(translations, name, value)[locale]?.trim();
      if (text) {
        explicitlyTranslated = true;
        return text;
      }
      // Model numbers, capacities and other ASCII identifiers are language-neutral.
      if (Array.from(value).some((character) => character.charCodeAt(0) > 127))
        fullyTranslated = false;
      return value;
    })
    .join(" ");
  return { name, fullyTranslated, explicitlyTranslated };
}

/** Synchronize affected combinations only. A manually edited SKU label
 * remains untouched until its canonical attributes change; hand-authored
 * localized names are not overwritten by unrelated translations. */
export function syncVariantNames<Row extends NameRow>(
  previous: NameDraft<Row>,
  next: NameDraft<Row>,
): Row[] {
  const previousRows = new Map(previous.rows.map((row) => [row.key, row]));
  const sameAxes = previous.axes === next.axes;
  const sameTranslations = previous.attributeTranslations === next.attributeTranslations;
  return next.rows.map((row) => {
    const old = previousRows.get(row.key);
    if (
      !old ||
      (sameAxes && sameTranslations && old.values === row.values) ||
      !complete(next.axes, row.values)
    )
      return row;
    const identityChanged =
      JSON.stringify(attributes(previous.axes, old.values)) !==
      JSON.stringify(attributes(next.axes, row.values));
    const name = identityChanged ? variantShortName(row.values) : row.name;
    const translations = getLocalizedFieldTranslations(row.translations, "name");
    let translationsChanged = false;
    for (const locale of supportedLocales) {
      if (locale === "zh-CN") continue;
      const before = localizedName(
        previous.axes,
        old.values,
        previous.attributeTranslations,
        locale,
      );
      const after = localizedName(next.axes, row.values, next.attributeTranslations, locale);
      if (
        !identityChanged &&
        before.name === after.name &&
        before.fullyTranslated === after.fullyTranslated
      )
        continue;
      const existing = translations[locale];
      // A custom localized label is deliberate. Only generated names, or
      // missing names for which all component labels exist, synchronize.
      if (existing && existing !== before.name) continue;
      const replacement =
        after.fullyTranslated && after.explicitlyTranslated && after.name !== name
          ? after.name
          : undefined;
      if (replacement === existing) continue;
      translationsChanged = true;
      if (replacement) translations[locale] = replacement;
      else delete translations[locale];
    }
    if (name === row.name && !translationsChanged) return row;
    return {
      ...row,
      name,
      ...(translationsChanged
        ? { translations: setLocalizedFieldTranslations(row.translations, "name", translations) }
        : {}),
    };
  });
}
