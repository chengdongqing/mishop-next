import { expect, it } from "vite-plus/test";
import { catalogDetailUrl, catalogReturnUrl, catalogUrl } from "./query";

it("returns from the product editor to the original page, filters and product anchor", () => {
  const list = catalogUrl(3, {
    filter: "published",
    query: "手机 & case",
    category: 5,
    sort: "price",
    direction: "asc",
  });
  const detail = new URL(catalogDetailUrl(10, list), "https://local.invalid");
  expect(detail.pathname).toBe("/admin/products/10");
  expect(catalogReturnUrl("10", detail.searchParams.get("from") ?? undefined)).toBe(
    list + "#product-10",
  );
  expect(catalogReturnUrl("10", undefined)).toBe("/admin/products");
  expect(catalogReturnUrl("10", "https://untrusted.example/?next=//untrusted.example")).toBe(
    "/admin/products#product-10",
  );
});
