/** An authored design is never cut or changed. Only the mockup source region
 * is sampled before fitting, masking and projecting a local preview layer. */
export type NormalizedSample = { left: number; top: number; width: number; height: number };
export type MockupSampleRegion = "left" | "right" | NormalizedSample;
export function validMockupSample(value: unknown): value is MockupSampleRegion {
  if (value === "left" || value === "right") return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as NormalizedSample;
  return (
    Object.keys(r).sort().join(",") === "height,left,top,width" &&
    [r.left, r.top, r.width, r.height].every((v) => typeof v === "number" && Number.isFinite(v)) &&
    r.left >= 0 &&
    r.top >= 0 &&
    r.width > 0 &&
    r.height > 0 &&
    r.left + r.width <= 1 + 1e-9 &&
    r.top + r.height <= 1 + 1e-9
  );
}
export function mockupSampleCrop(
  region: MockupSampleRegion | undefined,
  size: { width: number; height: number } | undefined,
) {
  if (!region || !size || !(size.width > 0 && size.height > 0)) return undefined;
  const r =
    typeof region === "string"
      ? { left: region === "right" ? 0.5 : 0, top: 0, width: 0.5, height: 1 }
      : region;
  return {
    left: r.left * size.width,
    top: r.top * size.height,
    width: r.width * size.width,
    height: r.height * size.height,
  };
}
export function normalizedMockupSample(
  rect: NormalizedSample,
  size: { width: number; height: number },
): MockupSampleRegion | undefined {
  const left = Math.max(0, Math.min(1, rect.left / size.width)),
    top = Math.max(0, Math.min(1, rect.top / size.height));
  const width = Math.min(1 - left, rect.width / size.width),
    height = Math.min(1 - top, rect.height / size.height);
  if (!(width > 0 && height > 0)) throw Error("Empty sample region");
  if (left === 0 && top === 0 && width === 1 && height === 1) return undefined;
  if (top === 0 && height === 1 && width === 0.5 && (left === 0 || left === 0.5))
    return left === 0 ? "left" : "right";
  return { left, top, width, height };
}
