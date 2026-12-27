import { expect, it } from "vite-plus/test";
import {
  orderedGallery,
  validatedGalleryOrder,
  validatedHiddenCatalogImages,
} from "./presentation-gallery-order";
it("explicit saved order survives reload, keeps selected identity and appends new real candidates", () => {
  const items = [
    { key: "mockup:1" },
    { key: "catalog:/a" },
    { key: "catalog:/b" },
    { key: "catalog:/new" },
  ];
  const selected = "catalog:/b",
    order = ["catalog:/b", "mockup:1", "catalog:/a"];
  const reload = orderedGallery(
    items,
    validatedGalleryOrder(
      order,
      items.map((x) => x.key),
    ),
  );
  expect(reload.map((x) => x.key)).toEqual([...order, "catalog:/new"]);
  expect(reload.find((x) => x.key === selected)).toBe(items[2]);
});
it("drops duplicate or foreign candidate keys while preserving exact currently authorized media identity", () => {
  expect(
    validatedGalleryOrder(
      ["catalog:https://unknown.invalid/a", "mockup:1", "mockup:1", "catalog:/a"],
      ["catalog:/a", "mockup:1"],
    ),
  ).toEqual(["mockup:1", "catalog:/a"]);
});

it("removed raw candidate cannot reappear on a saved gallery reload and restoration appends it without changing model identity", () => {
  const models = [{ key: "mockup:1" }];
  const catalog = [
    { key: "catalog:/a", url: "/a" },
    { key: "catalog:/b", url: "/b" },
  ];
  const hidden = validatedHiddenCatalogImages(
    ["/a", "/a", "/foreign"],
    catalog.map((c) => c.url),
  );
  const items = [...models, ...catalog.filter((c) => !hidden?.includes(c.url))];
  expect(orderedGallery(items, ["mockup:1", "catalog:/a", "catalog:/b"]).map((c) => c.key)).toEqual(
    ["mockup:1", "catalog:/b"],
  );
  expect(
    orderedGallery([...models, ...catalog], ["mockup:1", "catalog:/b"]).map((c) => c.key),
  ).toEqual(["mockup:1", "catalog:/b", "catalog:/a"]);
});
