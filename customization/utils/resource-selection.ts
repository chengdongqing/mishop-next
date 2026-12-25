/** A selector value must resolve to an actual option, never an unmatched
 * legacy/imported ID that Ant Select would render as a number. */
export function resourceId(value: unknown): number | undefined {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value)))
    return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function findResourceOption<T extends { id: unknown }>(
  options: readonly T[] | undefined,
  value: unknown,
): T | undefined {
  const id = resourceId(value);
  if (id === undefined) return undefined;
  return options?.find((option) => resourceId(option.id) === id);
}

/** Existing imports may incorrectly reference their root category as the
 * chosen child. Recover only an unambiguous child owning the supplied leaf;
 * never invent a first-child selection. */
export function resolveGroupDefault<
  T extends {
    id: unknown;
    list?: readonly { id: unknown }[];
  },
>(groups: readonly T[], groupValue: unknown, leafValue: unknown): T | undefined {
  const group = findResourceOption(groups, groupValue);
  if (group) return group;
  const leaf = resourceId(leafValue);
  if (leaf === undefined) return undefined;
  const matches = groups.filter((item) => !!findResourceOption(item.list, leaf));
  return matches.length === 1 ? matches[0] : undefined;
}

export type SelectThumbnailOption = {
  category_type?: unknown;
  children_type?: unknown;
  relation_id?: unknown;
  thumb_image_url?: string;
};

/** The historical importer stored a generic placeholder as the thumbnail of
 * categories that had no source thumbnail. It is not a genuine option image.
 * Preserve the same placeholder for actual child resources, where it may
 * represent a missing artwork asset rather than absent category metadata. */
export function isResourceCategoryOption(option: SelectThumbnailOption) {
  return (
    option.relation_id === undefined &&
    (option.category_type !== undefined || option.children_type !== undefined)
  );
}

export function resourceThumbnail(option: SelectThumbnailOption) {
  const category = isResourceCategoryOption(option);
  const thumbnail =
    typeof option.thumb_image_url === "string" ? option.thumb_image_url.trim() : undefined;
  if (
    category &&
    thumbnail &&
    /(?:^|\/)teeinblue-import-placeholder\.svg(?:[?#]|$)/.test(thumbnail)
  )
    return undefined;
  return thumbnail || undefined;
}
