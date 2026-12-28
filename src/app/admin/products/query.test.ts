import { expect, it } from "vite-plus/test";
import { catalogDetailUrl, catalogReturnUrl, catalogUrl } from "./query";

it("uses a clean product detail URL and preserves explicitly supplied legacy fallback filters", () => {
  const list = catalogUrl(3, {
    filter: "published",
    query: "手机 & case",
    category: 5,
    sort: "price",
    direction: "asc",
  });
  expect(catalogDetailUrl(10)).toBe("/admin/products/10");
  expect(catalogReturnUrl("10", list.split("?")[1])).toBe(list + "#product-10");
  expect(catalogReturnUrl("10", undefined)).toBe("/admin/products");
  expect(catalogReturnUrl("10", "https://untrusted.example/?next=//untrusted.example")).toBe(
    "/admin/products#product-10",
  );
});
