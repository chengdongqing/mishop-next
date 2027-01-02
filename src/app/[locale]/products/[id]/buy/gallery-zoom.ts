export const gallerySize = 560;
export const galleryZoom = 2.5;
const radius = 90;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function containedImage(
  width: number,
  height: number,
  viewportWidth = gallerySize,
  viewportHeight = viewportWidth,
) {
  if (!(width > 0 && height > 0 && viewportWidth > 0 && viewportHeight > 0)) return null;
  const scale = Math.min(viewportWidth / width, viewportHeight / height);
  const w = width * scale,
    h = height * scale;
  return { left: (viewportWidth - w) / 2, top: (viewportHeight - h) / 2, width: w, height: h };
}

export type ImageArea = NonNullable<ReturnType<typeof containedImage>>;

export function zoomAt(area: ImageArea, x: number, y: number) {
  // Clamp the sampled point, not the lens edge. The same source pixel stays
  // under the pointer even at a corner of a letterboxed image.
  const centerX = clamp(x, area.left, area.left + area.width);
  const centerY = clamp(y, area.top, area.top + area.height);
  return {
    left: centerX - radius,
    top: centerY - radius,
    width: radius * 2,
    height: radius * 2,
    backgroundSize: `${area.width * galleryZoom}px ${area.height * galleryZoom}px`,
    backgroundPosition: `${radius - (centerX - area.left) * galleryZoom}px ${radius - (centerY - area.top) * galleryZoom}px`,
  };
}
