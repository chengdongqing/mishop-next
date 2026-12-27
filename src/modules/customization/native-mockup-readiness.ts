/** Explicit independent readiness gates for a live native mockup. */
export type MockupAssetStatus = "loading" | "ready" | "invalid";
export type MockupReadiness =
  | "ready"
  | "asset-invalid"
  | "base-loading"
  | "overlay-loading"
  | "artwork-loading"
  | "perspective-unsupported"
  | "layout-loading";
export function mockupReadiness({
  artworkReady,
  baseStatus,
  overlayStatus,
  perspective,
  perspectiveSupported,
  scale,
}: {
  artworkReady: boolean;
  baseStatus: MockupAssetStatus;
  overlayStatus: MockupAssetStatus;
  perspective: boolean;
  perspectiveSupported: boolean;
  scale: number;
}): MockupReadiness {
  if (baseStatus === "invalid" || overlayStatus === "invalid") return "asset-invalid";
  if (perspective && !perspectiveSupported) return "perspective-unsupported";
  if (baseStatus !== "ready") return "base-loading";
  if (overlayStatus !== "ready") return "overlay-loading";
  if (!artworkReady) return "artwork-loading";
  if (perspective && (!Number.isFinite(scale) || scale <= 0)) return "layout-loading";
  return "ready";
}
export function positiveMockupScale(pixelWidth: number, compositionWidth: number): number {
  const scale = pixelWidth / compositionWidth;
  return Number.isFinite(scale) && scale > 0 ? scale : 0;
}
export type MockupImageDimensions = { url: string; width: number; height: number };
/** Attach handlers before src and check already-complete cached images. */
export async function verifyMockupImage(
  source: MockupImageDimensions,
  factory: () => HTMLImageElement = () => new Image(),
): Promise<void> {
  const image = factory();
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
    };
    const check = () => {
      cleanup();
      if (image.naturalWidth === source.width && image.naturalHeight === source.height) resolve();
      else reject(Error("Image dimensions changed"));
    };
    image.onload = check;
    image.onerror = () => {
      cleanup();
      reject(Error("Image unavailable"));
    };
    image.src = source.url;
    if (image.complete) check();
  });
  if (typeof image.decode === "function") await image.decode();
}
