export const gallerySize = 560;
const zoom = 2.5;
const radius = 90;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function containedImage(width: number, height: number) {
  if (!(width > 0 && height > 0)) return null;
  const scale = gallerySize / Math.max(width, height);
  const w = width * scale,
    h = height * scale;
  return { left: (gallerySize - w) / 2, top: (gallerySize - h) / 2, width: w, height: h };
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
    backgroundSize: `${area.width * zoom}px ${area.height * zoom}px`,
    backgroundPosition: `${radius - (centerX - area.left) * zoom}px ${radius - (centerY - area.top) * zoom}px`,
  };
}
