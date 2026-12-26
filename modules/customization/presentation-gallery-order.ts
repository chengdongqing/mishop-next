export function orderedGallery<T extends { key: string }>(items: T[], order?: string[]): T[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const result: T[] = [];
  for (const key of order ?? []) {
    const item = byKey.get(key);
    if (item) {
      result.push(item);
      byKey.delete(key);
    }
  }
  return [...result, ...byKey.values()];
}
export function validatedGalleryOrder(
  order: string[] | undefined,
  allowed: string[],
): string[] | undefined {
  if (!order) return undefined;
  const valid = new Set(allowed);
  return [...new Set(order)].filter((key) => valid.has(key));
}

/** Hidden images are a presentation preference, never a catalog deletion. */
export function validatedHiddenCatalogImages(
  hidden: string[] | undefined,
  catalogUrls: string[],
): string[] | undefined {
  if (!hidden) return undefined;
  const allowed = new Set(catalogUrls);
  const result = [...new Set(hidden)].filter((url) => allowed.has(url));
  return result.length ? result : undefined;
}
