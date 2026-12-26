import { expect, it } from "vite-plus/test";
import { catalogMockupImages } from "./catalog-mockup-images";
it("keeps actual product and variant gallery images once with all SKU associations", () => {
  const main = "https://cdn.cnbj1.fds.api.mi-img.com/main.png",
    red = "https://cdn.cnbj1.fds.api.mi-img.com/red.png",
    blue = "https://cdn.cnbj1.fds.api.mi-img.com/blue.png";
  const items = catalogMockupImages(main, [
    { id: 1, name: "Red", imageUrl: red, galleryUrls: [main, red] },
    { id: 2, name: "Blue", imageUrl: blue, galleryUrls: [main, blue, red] },
  ]);
  expect(items.map((x) => x.url)).toEqual([main, red, blue]);
  expect(items[0].skuIds).toEqual([1, 2]);
  expect(items[1].skuIds).toEqual([1, 2]);
  expect(catalogMockupImages("/pod-preview-demo.svg", [])).toHaveLength(1);
  expect(catalogMockupImages("javascript:alert(1)", [])).toHaveLength(0);
});
