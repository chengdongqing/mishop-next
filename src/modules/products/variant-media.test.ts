import { expect, it } from "vite-plus/test";
import {
  activeVariantMedia,
  initializeVariantMedia,
  resolveVariantMedia,
  resolveVariantDisplayMedia,
  syncVariantMedia,
} from "./variant-media";
import type { VariantMedia } from "@/types/product";

const grouped: VariantMedia = {
  axis: "颜色",
  groups: [
    { value: "黑色", pictureUrl: "/black.png", gallery: ["/b1.png", "/b2.png"] },
    { value: "白色", pictureUrl: "/white.png", gallery: ["/w1.png"] },
  ],
};
const attrs = (color: string, capacity: string) => [
  { name: "颜色", value: color },
  { name: "容量", value: capacity },
];
const sku = (color: string, capacity: string, mediaOverride = false) => ({
  attributes: attrs(color, capacity),
  pictureUrl: "/old.png",
  gallery: ["/old1.png"],
  mediaOverride,
});

it("shares canonical color images across capacities, not across colors, and allows explicit overrides", () => {
  expect(resolveVariantMedia(grouped, sku("黑色", "128"), "/product.png")).toEqual(
    resolveVariantMedia(grouped, sku("黑色", "256"), "/product.png"),
  );
  expect(resolveVariantMedia(grouped, sku("白色", "256"), "/product.png")).toEqual({
    pictureUrl: "/white.png",
    gallery: ["/w1.png"],
  });
  expect(resolveVariantMedia(grouped, sku("黑色", "256", true), "/product.png")).toEqual({
    pictureUrl: "/old.png",
    gallery: ["/old1.png"],
  });
  expect(resolveVariantMedia(null, sku("白色", "128"), "/product.png")).toEqual({
    pictureUrl: "/old.png",
    gallery: ["/old1.png"],
  });
  expect(
    resolveVariantMedia(
      grouped,
      { ...sku("黑色", "128", true), pictureUrl: "", gallery: [] },
      "/product.png",
    ),
  ).toEqual({ pictureUrl: "/product.png", gallery: [] });
  expect(
    resolveVariantMedia(
      { axis: "颜色", groups: [{ value: "黑色", pictureUrl: "", gallery: [] }] },
      sku("黑色", "128"),
      "/product.png",
    ),
  ).toEqual({ pictureUrl: "/product.png", gallery: [] });
});

const axes = ["颜色", "容量"];
const rows = [
  { key: "b128", values: ["黑色", "128"], pictureUrl: "/black.png", gallery: ["/b1.png"] },
  { key: "b256", values: ["黑色", "256"], pictureUrl: "/special.png", gallery: ["/special1.png"] },
  { key: "w128", values: ["白色", "128"], pictureUrl: "/white.png", gallery: ["/w1.png"] },
  { key: "w256", values: ["白色", "256"], pictureUrl: "", gallery: [] },
];
it("seeds shared groups without inferring overrides from differing legacy images", () => {
  const before = JSON.stringify(rows);
  const initialized = initializeVariantMedia("颜色", axes, rows);
  expect(initialized.config.groups).toEqual([
    { value: "黑色", pictureUrl: "/black.png", gallery: ["/b1.png"] },
    { value: "白色", pictureUrl: "/white.png", gallery: ["/w1.png"] },
  ]);
  expect(initialized.rows.map((r) => r.mediaOverride)).toEqual([false, false, false, false]);
  expect(initialized.rows.map(({ mediaOverride: _mediaOverride, ...row }) => row)).toEqual(rows);
  const explicit = rows.map((r) => ({ ...r, mediaOverride: r.key === "b256" }));
  const changed = initializeVariantMedia("颜色", axes, explicit);
  expect(changed.rows.map((r) => r.mediaOverride)).toEqual([false, true, false, false]);
  expect(changed.rows[1].pictureUrl).toBe("/special.png");
  expect(changed.rows[1].gallery).toEqual(["/special1.png"]);
  const switched = initializeVariantMedia("容量", axes, changed.rows, changed.config);
  expect(switched.rows.map((r) => r.mediaOverride)).toEqual([false, true, false, false]);
  expect(JSON.stringify(rows)).toBe(before);
});
it("adds new values and carries a renamed canonical group from the previous row", () => {
  const renamed = rows.map((row) =>
    row.key === "w128" ? { ...row, values: ["银色", "128"] } : row,
  );
  const next = syncVariantMedia(grouped, axes, renamed, { axes, rows, config: grouped });
  expect(next.groups.find((g) => g.value === "银色")).toEqual({
    value: "银色",
    pictureUrl: "/white.png",
    gallery: ["/w1.png"],
  });
  expect(next.groups.find((g) => g.value === "黑色")).toEqual(grouped.groups[0]);
  const modified = {
    ...grouped,
    groups: grouped.groups.map((g) => (g.value === "黑色" ? { ...g, gallery: [] } : g)),
  };
  expect(
    syncVariantMedia(modified, axes, rows, { axes, rows, config: grouped }).groups[0].gallery,
  ).toEqual([]);
});

it("temporarily blank values do not erase group images, while inactive groups are not submitted", () => {
  const blanked = rows.map((row) =>
    row.key.startsWith("w") ? { ...row, values: ["", row.values[1]] } : row,
  );
  const next = syncVariantMedia(grouped, axes, blanked, { axes, rows, config: grouped });
  expect(next.groups.find((group) => group.value === "白色")).toEqual(grouped.groups[1]);
  expect(activeVariantMedia(next, axes, blanked)?.groups).toEqual([grouped.groups[0]]);
  const recovered = syncVariantMedia(next, axes, rows, { axes, rows: blanked, config: next });
  expect(activeVariantMedia(recovered, axes, rows)).toEqual(grouped);
});

it("group storefront gallery starts with its main image, keeps added images, deduplicates and leaves old SKU galleries alone", () => {
  const config = {
    axis: "颜色",
    groups: [
      {
        value: "黑色",
        pictureUrl: "/black.png",
        gallery: ["/black-extra.png", "/black.png", "/black-extra.png"],
      },
      { value: "白色", pictureUrl: "/white.png", gallery: [] },
    ],
  };
  const original = JSON.stringify(config);
  expect(resolveVariantDisplayMedia(config, sku("黑色", "128"), "/product.png")).toEqual({
    pictureUrl: "/black.png",
    gallery: ["/black.png", "/black-extra.png"],
  });
  expect(resolveVariantDisplayMedia(config, sku("黑色", "256"), "/product.png").gallery).toEqual([
    "/black.png",
    "/black-extra.png",
  ]);
  expect(resolveVariantDisplayMedia(config, sku("白色", "128"), "/product.png").gallery).toEqual([
    "/white.png",
  ]);
  expect(
    resolveVariantDisplayMedia(config, sku("黑色", "256", true), "/product.png").gallery,
  ).toEqual(["/old1.png"]);
  expect(resolveVariantDisplayMedia(null, sku("黑色", "256"), "/product.png").gallery).toEqual([
    "/old1.png",
  ]);
  expect(JSON.stringify(config)).toBe(original);
});
