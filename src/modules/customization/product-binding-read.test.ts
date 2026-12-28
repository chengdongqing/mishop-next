import { beforeEach, expect, it, vi } from "vite-plus/test";
import { listCustomizationProducts } from "./product-binding-read";
const mocks = vi.hoisted(() => ({
  permission: vi.fn(),
  execute: vi.fn(),
  forbidden: vi.fn(() => {
    throw Error("forbidden");
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/modules/products/admin-search", () => ({
  rankProductIds: async (_db: unknown, q: string) => (q ? [154] : null),
}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: () => 42 }));
vi.mock("@pod/server/auth", () => ({ customizationPermission: mocks.permission }));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({ $client: { execute: mocks.execute } }),
}));
vi.mock("next/navigation", () => ({
  forbidden: mocks.forbidden,
  redirect: () => {
    throw Error("redirect");
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.permission.mockResolvedValue("editor");
  mocks.execute.mockImplementation(async (sql: string) =>
    sql.includes("SELECT can_publish")
      ? [[{ can_publish: 1 }]]
      : sql.includes("JSON_EXTRACT(draft")
        ? [
            [
              {
                product_id: 154,
                mockups: [
                  { imageUrl: "/api/customization/media/demo" },
                  { imageUrl: "https://outside.invalid/file" },
                ],
              },
            ],
          ]
        : sql.includes("COUNT(*) AS total")
          ? [[{ total: 1 }]]
          : [
              [
                {
                  id: 154,
                  name: "Mug",
                  ...(sql.includes("AS configuration_name")
                    ? { configuration_name: "Customized mug" }
                    : {}),
                  enabled: 1,
                  revision: sql.includes("IS NOT NULL") ? 2 : null,
                  published_revision: null,
                  designCount: 1,
                },
              ],
            ],
  );
});
it("lists only configured customized products and binds pagination/search params", async () => {
  const result = await listCustomizationProducts(2, " mug ");
  expect(result.products).toMatchObject([
    { id: 154, name: "Customized mug", productName: "Mug", revision: 2, previewState: "draft" },
  ]);
  expect(
    mocks.execute.mock.calls.slice(0, 2).every(([sql]) => sql.includes("c.product_id IS NOT NULL")),
  ).toBe(true);
  expect(mocks.execute.mock.calls[1][1]).toEqual(["[154]", "mug", 25, 25]);
  expect(mocks.execute.mock.calls[1][0]).toContain("$.configurationName");
  expect(mocks.execute.mock.calls[1][0]).toContain(
    "ORDER BY c.updated_at DESC,c.product_id DESC LIMIT",
  );
});
it("new product selector only lists unconfigured products, and read-only cannot open it", async () => {
  await listCustomizationProducts(1, "", "available");
  expect(mocks.execute.mock.calls.every(([sql]) => sql.includes("c.product_id IS NULL"))).toBe(
    true,
  );
  mocks.execute.mockClear();
  mocks.permission.mockResolvedValue("viewer");
  await expect(listCustomizationProducts(1, "", "available")).rejects.toThrow("forbidden");
  expect(mocks.execute).not.toHaveBeenCalled();
});

it("uses real publication revision filters and approved local mockup thumbnails", async () => {
  const result = await listCustomizationProducts(1, "", "configured", "updateRequired");
  expect(
    mocks.execute.mock.calls
      .slice(0, 2)
      .every(([sql]) => sql.includes("c.published_revision<>c.revision")),
  ).toBe(true);
  expect(result.publishable).toBe(true);
  expect(result.products[0].images).toEqual(["/api/customization/media/demo"]);
});
