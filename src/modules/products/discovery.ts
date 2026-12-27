// 按楼层上架商品的共同分类导流。跨一级类目或关系缺失时保留原运营关键词。
export function floorDestination(
  categories: { id: number | null; parentId: number | null }[],
  keyword: string,
) {
  const fallback = "/search?q=" + encodeURIComponent(keyword);
  const first = categories[0];
  if (!first?.id || first.parentId === null) return fallback;
  const root = first.parentId || first.id;
  if (!categories.every((c) => c.id && c.parentId !== null && (c.parentId || c.id) === root))
    return fallback;
  const params = new URLSearchParams({ categoryId: String(root) });
  if (first.parentId && categories.every((c) => c.id === first.id))
    params.set("subCategoryId", String(first.id));
  return "/search?" + params;
}

export function availability(maxStock: number | null) {
  if (maxStock === null) return "unconfigured";
  return maxStock > 0 ? "available" : "sold-out";
}
export type Availability = ReturnType<typeof availability>;
export function availabilityLabel(state: Availability) {
  return state === "available" ? "" : state === "sold-out" ? "暂时缺货" : "暂无可选规格";
}

// One representative thumbnail per colour and URL, capped for the search card.
export function searchThumbnails(
  skus: { pictureUrl: string; attributes?: { name: string; value: string }[] | null }[],
  fallback: string,
) {
  const photos: string[] = [];
  const colors = new Set<string>(),
    urls = new Set<string>();
  for (const sku of skus) {
    const url = sku.pictureUrl?.trim();
    if (!url) continue;
    const color = Array.isArray(sku.attributes)
      ? sku.attributes
          .find((a) => /^(颜色|色彩|配色|颜色分类|colou?r)$/i.test(a.name.trim()))
          ?.value.trim()
      : undefined;
    let key = url;
    if (/^https?:\/\//i.test(url) && URL.canParse(url)) {
      const parsed = new URL(url);
      parsed.hash = "";
      for (const param of ["f", "format", "w", "h", "width", "height"])
        parsed.searchParams.delete(param);
      key = parsed.host + parsed.pathname + parsed.search;
    }
    if (urls.has(key) || (color && colors.has(color))) continue;
    urls.add(key);
    if (color) colors.add(color);
    photos.push(url);
    if (photos.length === 4) break;
  }
  return photos.length ? photos : fallback ? [fallback] : [];
}
