import type { ProductSku, SkuAttribute, VariantMedia, VariantMediaGroup } from "@/types/product";

export type VariantImageFields = Pick<ProductSku, "pictureUrl" | "gallery">;
type SkuMedia = VariantImageFields & {
  attributes: SkuAttribute[];
  mediaOverride?: boolean;
};

/** Only canonical attribute strings determine membership; localized labels never do. */
function sharedMediaGroup(config: VariantMedia | null | undefined, sku: SkuMedia) {
  if (!config || sku.mediaOverride) return undefined;
  const value = sku.attributes.find((attribute) => attribute.name === config.axis)?.value;
  return config.groups.find((group) => group.value === value);
}

export function resolveVariantMedia(
  config: VariantMedia | null | undefined,
  sku: SkuMedia,
  productPicture: string,
): VariantImageFields {
  const group = sharedMediaGroup(config, sku);
  return group
    ? { pictureUrl: group.pictureUrl || productPicture, gallery: group.gallery }
    : { pictureUrl: sku.pictureUrl || productPicture, gallery: sku.gallery };
}

/** Grouped detail displays the group main image first, followed by its own
 * gallery. Independent and explicit-override SKU galleries use their stored
 * image lists. Never mutate the raw group or SKU image lists. */
export function resolveVariantDisplayMedia(
  config: VariantMedia | null | undefined,
  sku: SkuMedia,
  productPicture: string,
): VariantImageFields {
  const media = resolveVariantMedia(config, sku, productPicture);
  if (!sharedMediaGroup(config, sku)) return media;
  return {
    ...media,
    gallery: [...new Set([media.pictureUrl, ...media.gallery].filter((url) => url.trim()))],
  };
}

type DraftMediaRow = VariantImageFields & {
  key: string;
  values: string[];
  mediaOverride?: boolean;
};
const rowMedia = (row: DraftMediaRow | undefined) => ({
  pictureUrl: row?.pictureUrl.trim() ?? "",
  gallery: row?.gallery ?? [],
});

export function canonicalGroupValues(
  axes: string[],
  rows: DraftMediaRow[],
  axis: string,
): string[] {
  const index = axes.findIndex((a) => a.trim() === axis);
  return index < 0
    ? []
    : [...new Set(rows.map((row) => row.values[index]?.trim() ?? "").filter(Boolean))];
}

/** Switching to group mode seeds one gallery per value. Sharing is the
 * explicit choice; only overrides deliberately set on SKU rows survive.
 * Preserve individual image data for independent editing. */
export function initializeVariantMedia<Row extends DraftMediaRow>(
  axis: string,
  axes: string[],
  rows: Row[],
  previous?: VariantMedia | null,
): { config: VariantMedia; rows: (Row & { mediaOverride: boolean })[] } {
  const index = axes.findIndex((name) => name.trim() === axis);
  const effective = rows.map((row) =>
    resolveVariantMedia(
      previous,
      {
        ...row,
        attributes: axes.map((name, i) => ({
          name: name.trim(),
          value: row.values[i]?.trim() ?? "",
        })),
      },
      "",
    ),
  );
  const groups = canonicalGroupValues(axes, rows, axis).map((value) => {
    const matching = rows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => row.values[index]?.trim() === value);
    const representative =
      matching.find(
        ({ row, i }) =>
          !row.mediaOverride && (effective[i].pictureUrl || effective[i].gallery.length),
      ) ??
      matching.find(({ i }) => effective[i].pictureUrl || effective[i].gallery.length) ??
      matching[0];
    return { value, ...effective[representative.i] };
  });
  return {
    config: { axis, groups },
    rows: rows.map((row) => ({ ...row, mediaOverride: !!row.mediaOverride })),
  };
}

/** Add newly entered group values without resetting the existing groups.
 * Removed values disappear on save; during editing, blank inputs cannot erase
 * the remaining groups. */
export function syncVariantMedia(
  config: VariantMedia,
  axes: string[],
  rows: DraftMediaRow[],
  previous: { axes: string[]; rows: DraftMediaRow[]; config: VariantMedia | null },
): VariantMedia {
  const index = axes.findIndex((name) => name.trim() === config.axis);
  if (index < 0) return config;
  const prevIndex = previous.axes.findIndex((name) => name.trim() === previous.config?.axis);
  const currentValues = canonicalGroupValues(axes, rows, config.axis);
  const active = currentValues.map((value): VariantMediaGroup => {
    const existing = config.groups.find((group) => group.value === value);
    if (existing) return existing;
    const row =
      rows.find((r) => r.values[index]?.trim() === value && !r.mediaOverride) ??
      rows.find((r) => r.values[index]?.trim() === value);
    const old = previous.rows.find((r) => r.key === row?.key);
    const oldValue = prevIndex >= 0 ? old?.values[prevIndex]?.trim() : undefined;
    const oldGroup = previous.config?.groups.find((group) => group.value === oldValue);
    return {
      value,
      ...(oldGroup
        ? { pictureUrl: oldGroup.pictureUrl, gallery: oldGroup.gallery }
        : rowMedia(row)),
    };
  });
  const groups = [
    ...active,
    ...config.groups.filter((group) => !currentValues.includes(group.value)),
  ];
  if (
    groups.length === config.groups.length &&
    groups.every((group, index) => group === config.groups[index])
  )
    return config;
  return { axis: config.axis, groups };
}

/** Only extant canonical values are submitted or shown; stale local groups
 * remain in the edit document until save so temporary text changes are safe. */
export function activeVariantMedia(
  config: VariantMedia | null,
  axes: string[],
  rows: DraftMediaRow[],
): VariantMedia | null {
  if (!config) return null;
  const values = canonicalGroupValues(axes, rows, config.axis);
  const active = new Set(values);
  if (config.groups.every((group) => active.has(group.value))) return config;
  return {
    axis: config.axis,
    groups: config.groups.filter((group) => active.has(group.value)),
  };
}
