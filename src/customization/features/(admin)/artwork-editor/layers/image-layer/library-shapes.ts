import type { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";

// The assets include visually repetitive rotations and subtly different edge counts. Keep one curated picker entry per
// recognizable geometric family without deleting assets used by saved artwork.
const families = [
  [1], // circle
  [2], // rounded square
  [3], // ellipse
  [4], // heart
  [5, 7, 23, 31], // diamond / rotated square
  [14, 22, 38], // triangle
  [8, 16, 32, 40], // pentagon
  [17, 25, 41], // hexagon
  [11, 19, 35, 43, 10, 26, 34, 20, 28, 44, 13, 29, 37], // representative many-sided polygon
  [15, 39, 6, 30], // sparkle
  [24, 9, 33], // classic star
  [27, 18, 42, 12, 36, 21, 45], // multi-point star
] as const;

const shapeUrl = (id: number) => `/pod-shapes/${id}.svg`;
const canonicalByUrl = new Map(
  families.flatMap(([first, ...aliases]) =>
    [first, ...aliases].map((id) => [shapeUrl(id), shapeUrl(first)] as const),
  ),
);

const libraryShapes: BaseImageProps<string>[] = families.map(([id]) => ({
  id: shapeUrl(id),
  thumb_image_url: shapeUrl(id),
}));

export function canonicalLibraryShape(url?: string) {
  return url ? (canonicalByUrl.get(url) ?? url) : undefined;
}

/** For an existing design, show the exact saved rotation in its family's one
 * selected cell. Do not normalize the stored URL and change the artwork. */
export function libraryShapeOptions(selected?: string) {
  const canonical = canonicalLibraryShape(selected);
  if (!selected || canonical === selected) return libraryShapes;
  return libraryShapes.map((item) =>
    item.id === canonical ? { ...item, thumb_image_url: selected } : item,
  );
}

export default libraryShapes;
