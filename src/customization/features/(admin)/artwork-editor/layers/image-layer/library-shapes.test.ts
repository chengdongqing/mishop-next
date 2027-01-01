import { expect, it } from "vite-plus/test";
import libraryShapes, { canonicalLibraryShape, libraryShapeOptions } from "./library-shapes";

it("groups all 45 legacy masks into 12 visually distinct selectable shapes", () => {
  const ids = new Set(libraryShapes.map((item) => item.id));
  expect(ids.size).toBe(12);
  for (let i = 1; i <= 45; i++) {
    expect(ids.has(canonicalLibraryShape(`/pod-shapes/${i}.svg`)!)).toBe(true);
  }
});
it("keeps the preview and original rotation of previously selected duplicate assets", () => {
  const saved = "/pod-shapes/37.svg";
  const canonical = canonicalLibraryShape(saved);
  expect(canonical).toBe("/pod-shapes/11.svg");
  expect(libraryShapeOptions(saved)).toHaveLength(12);
  expect(libraryShapeOptions(saved).find((item) => item.id === canonical)?.thumb_image_url).toBe(
    saved,
  );
  expect(libraryShapes.find((item) => item.id === canonical)?.thumb_image_url).toBe(canonical);
});
