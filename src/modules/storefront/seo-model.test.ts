import { it, expect } from "vite-plus/test";
import { pageSeo, seoScope, homeSeo, parseSeo, defaultSeo } from "./seo-model";
it("keeps localized defaults and validates overrides", () => {
  expect(homeSeo(defaultSeo, "Store")).toEqual({ title: "Store", description: "Store" });
  expect(
    homeSeo(parseSeo({ siteTitle: " Shop ", metaTitle: "Home", metaDescription: " " })!, "Store"),
  ).toEqual({ title: "Home", description: "Shop", applicationName: "Shop" });
  expect(parseSeo({ ...defaultSeo, siteTitle: "a".repeat(121) })).toBeNull();
  expect(parseSeo({ ...defaultSeo, metaDescription: 42 })).toBeNull();
});

it("uses one brand suffix and prioritizes page descriptions", () => {
  const global = { ...defaultSeo, siteTitle: "Shop", metaDescription: "Global" };
  const local = { ...defaultSeo, metaTitle: "Phone · Shop", metaDescription: "Custom" };
  expect(pageSeo(global, local, "Store", "Product", "Summary", "Specs")).toEqual({
    title: "Phone · Specs · Shop",
    description: "Custom",
  });
  expect(pageSeo(global, defaultSeo, "Store", "Product", "Summary")).toEqual({
    title: "Product · Shop",
    description: "Summary",
  });
  expect(pageSeo(global, defaultSeo, "Store", "Category")).toEqual({
    title: "Category · Shop",
    description: "Global",
  });
  for (const invalid of ["category:0", "foo:1", "product:9999999999"])
    expect(seoScope(invalid)).toBeNull();
});
