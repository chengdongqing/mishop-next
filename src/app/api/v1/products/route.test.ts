import { beforeEach, expect, it, vi } from "vite-plus/test";
import { GET } from "./route";

const { searchProducts } = vi.hoisted(() => ({ searchProducts: vi.fn() }));
vi.mock("@/modules/products/read", () => ({ searchProducts }));

const request = (query = "") => new Request("http://localhost/api/v1/products" + query);
beforeEach(() => {
  searchProducts.mockReset();
});

it("returns a stable public projection with decimal strings and live cache policy", async () => {
  const product = {
    id: 7,
    name: "Fixture",
    slug: "fixture",
    price: "9.90",
    pictureUrls: ["/fixture.png"],
    availability: "available",
  };
  searchProducts.mockResolvedValue({
    page: 2,
    size: 20,
    pages: 3,
    total: 41,
    searchDegraded: false,
    data: [{ ...product, cost: "1.00", stocks: 9 }],
  });
  const response = await GET(request("?q=phone&categoryId=2&onlyAvailable=1&page=2"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(searchProducts).toHaveBeenCalledExactlyOnceWith({
    keyword: "phone",
    categoryId: 2,
    onlyAvailable: true,
    orderBy: undefined,
    page: 2,
    size: 20,
  });
  expect(await response.json()).toEqual({
    page: 2,
    pageSize: 20,
    totalPages: 3,
    total: 41,
    searchDegraded: false,
    items: [{ ...product, originalPrice: null }],
  });
});

it.each(["?page=0", "?page=501", "?page=1&page=2", "?size=2000", "?onlyAvailable=true"])(
  "rejects invalid query %s before querying the catalog",
  async (query) => {
    const response = await GET(request(query));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_query" });
    expect(searchProducts).not.toHaveBeenCalled();
  },
);

it("maps infrastructure errors to a stable payload", async () => {
  searchProducts.mockRejectedValue(Error("private database details"));
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "catalog_unavailable" });
});
