/** Physical measurement belongs to an artwork, either explicitly shared across
 * variants or overridden for one actual SKU. Never borrow another SKU's size. */
export type PhysicalPrintRegion = {
  artworkId: number;
  skuId?: number;
  widthMm: number;
  heightMm: number;
  dpi: number;
};
export function selectSkuPhysicalRegions(
  specifications: readonly PhysicalPrintRegion[],
  artworkIds: readonly number[],
  skuId?: number,
) {
  return artworkIds.flatMap((artworkId) => {
    const matching =
      skuId === undefined
        ? []
        : specifications.filter((r) => r.artworkId === artworkId && r.skuId === skuId);
    const shared = specifications.filter((r) => r.artworkId === artworkId && r.skuId === undefined);
    if (matching.length > 1 || shared.length > 1) throw Error("Duplicate physical print region");
    const region = matching[0] ?? shared[0];
    return region ? [region] : [];
  });
}
export function resolveSkuPrintRegions(
  specifications: readonly PhysicalPrintRegion[],
  artworkIds: readonly number[],
  skuId: number,
) {
  return selectSkuPhysicalRegions(specifications, artworkIds, skuId).map((region) => ({
    printAreaId: region.artworkId,
    widthMm: region.widthMm,
    heightMm: region.heightMm,
    dpi: region.dpi,
  }));
}
export function exceedsPrintPixelBudget(regions: readonly PhysicalPrintRegion[]) {
  if (regions.length > 30) return true;
  const pixels = regions.map((r) => [
    Math.round((r.widthMm / 25.4) * r.dpi),
    Math.round((r.heightMm / 25.4) * r.dpi),
  ]);
  return (
    pixels.some(([w, h]) => w < 1 || h < 1 || w > 12000 || h > 12000 || w * h > 40_000_000) ||
    pixels.reduce((total, [w, h]) => total + w * h, 0) > 80_000_000
  );
}
