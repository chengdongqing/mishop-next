import { expect, it, vi } from "vite-plus/test";
import { readPublicationReview } from "./publish";

const fixture = vi.hoisted(() => ({
  grant: { read: true, publish: false },
  snapshot: vi.fn(),
  check: vi.fn(),
}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 17 }));
vi.mock("@/modules/products/search-revision", () => ({ invalidateCatalogSearch: vi.fn() }));
vi.mock("./editor", () => ({
  lockedCatalog: fixture.snapshot,
  publicationCheck: fixture.check,
  version: () => "reviewed",
}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    transaction: (run: (tx: unknown) => unknown) => {
      const tx = { select: () => tx, from: () => tx, where: () => tx, for: () => [fixture.grant] };
      return run(tx);
    },
  }),
}));

it("列表核对需要阅读和发布授权，只返回已校验的规格、价格、库存和版本", async () => {
  expect((await readPublicationReview(5)).ok).toBe(false);
  fixture.grant = { read: false, publish: true };
  expect((await readPublicationReview(5)).ok).toBe(false);
  expect(fixture.snapshot).not.toHaveBeenCalled();
  fixture.grant = { read: true, publish: true };
  fixture.snapshot.mockResolvedValue({
    enabled: false,
    name: "样品",
    variants: [{ id: 2, name: "红色", price: "19.00", stocks: 3, costPrice: "10.00" }],
  });
  fixture.check.mockResolvedValueOnce({ ok: false, error: "请先补齐商品主图" });
  expect(await readPublicationReview(5)).toEqual({ ok: false, error: "请先补齐商品主图" });
  fixture.check.mockResolvedValueOnce({ ok: true, data: {} });
  expect(await readPublicationReview(5)).toEqual({
    ok: true,
    data: {
      name: "样品",
      version: "reviewed",
      variants: [{ id: 2, name: "红色", price: "19.00", stocks: 3 }],
    },
  });
});
