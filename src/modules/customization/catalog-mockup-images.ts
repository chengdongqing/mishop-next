export type CatalogMockupImage = { url: string; skuIds: number[]; name: string };
type CatalogImageSku = {
  id: number;
  name: string;
  imageUrl?: string;
  galleryUrls?: readonly string[];
};
/** Existing catalog images are preview candidates, not saved mockups. Deduplicate
 * image URLs without dropping the real variant associations. */
export function catalogMockupImages(
  productImage: string | undefined,
  skus: readonly CatalogImageSku[],
): CatalogMockupImage[] {
  const byUrl = new Map<string, CatalogMockupImage>();
  function add(url: string | undefined, skuId?: number, name?: string) {
    if (!url) return;
    let parsed: URL;
    try {
      parsed = new URL(url, "https://catalog.invalid");
    } catch {
      return;
    }
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.hash ||
      url.startsWith("//")
    )
      return;
    if (!url.startsWith("/") && !url.startsWith("https://")) return;
    const prior = byUrl.get(url);
    if (prior) {
      if (skuId && !prior.skuIds.includes(skuId)) prior.skuIds.push(skuId);
      return;
    }
    byUrl.set(url, {
      url,
      skuIds: skuId ? [skuId] : [],
      name: name || parsed.pathname.split("/").pop() || "Image",
    });
  }
  add(productImage);
  for (const sku of skus) {
    add(sku.imageUrl, sku.id, sku.name);
    for (const url of sku.galleryUrls ?? []) add(url, sku.id, sku.name);
  }
  return [...byUrl.values()];
}
