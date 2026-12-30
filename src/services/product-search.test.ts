import { expect, it, vi } from "vite-plus/test";
import { suggestStoreProducts } from "./products";
import { ProductOrderBy } from "@/enums/product";
const { search } = vi.hoisted(() => ({ search: vi.fn() }));
vi.mock("@/modules/products/read", () => ({ searchProducts: search }));
it("public suggestion action rejects empty/nonstring/oversize, and uses same bounded relevance results", async () => {
  search.mockResolvedValue({
    data: [{ name: "小米手机" }, { name: "小米耳机" }],
    searchDegraded: false,
  });
  for (const value of ["", "   ", null, 123, "x".repeat(101)])
    expect(await suggestStoreProducts(value)).toEqual([]);
  expect(search).not.toHaveBeenCalled();
  expect(await suggestStoreProducts("xiaomii")).toEqual(["小米手机", "小米耳机"]);
  expect(search).toHaveBeenCalledExactlyOnceWith({
    keyword: "xiaomii",
    locale: "zh-CN",
    orderBy: ProductOrderBy.RELEVANCE,
    size: 8,
    page: 1,
  });
});

it("suppresses literal degraded suggestions", async () => {
  search.mockResolvedValue({ data: [{ name: "literal" }], searchDegraded: true });
  expect(await suggestStoreProducts("literal")).toEqual([]);
});
