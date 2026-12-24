import { beforeEach, expect, it, vi } from "vite-plus/test";
import { readCatalog } from "./catalog";

const { session, select } = vi.hoisted(() => ({ session: vi.fn(), select: vi.fn() }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: session }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({ select }) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
  forbidden: () => {
    throw Error("403");
  },
  notFound: () => {
    throw new Error("404");
  },
}));

beforeEach(() => {
  session.mockReset();
  select.mockReset();
});

it("访客先登录，不查询后台数据", async () => {
  session.mockResolvedValue(null);
  await expect(readCatalog(1)).rejects.toThrow("/auth/signin?callback=/admin");
  expect(select).not.toHaveBeenCalled();
});

function grant(rows: { id: number; canReadCatalog?: boolean }[]) {
  session.mockResolvedValue(7);
  select.mockReturnValueOnce({ from: () => ({ where: () => ({ limit: () => rows }) }) });
}

it("普通用户只查询授权，不查询商品", async () => {
  grant([]);
  await expect(readCatalog(1)).rejects.toThrow("403");
  expect(select).toHaveBeenCalledTimes(1);
});

it("后台其他岗位不可读取商品或成本", async () => {
  grant([{ id: 7, canReadCatalog: false }]);
  await expect(readCatalog(1)).rejects.toThrow("403");
  expect(select).toHaveBeenCalledTimes(1);
});

it("授权用户按页查看商品，额外一行仅判断下一页", async () => {
  grant([{ id: 7, canReadCatalog: true }]);
  const rows = Array.from({ length: 21 }, (_, id) => ({
    id,
    variants: 0,
    stock: null,
    minPrice: "0.00",
    originalPrice: null,
    sales: 0,
  }));
  const derived = {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    as: vi.fn(() => ({
      productId: 1,
      variants: 0,
      stock: null,
      minPrice: "0",
      originalPrice: null,
      costPrice: null,
      units: 0,
    })),
  };
  select.mockReturnValueOnce(derived).mockReturnValueOnce(derived);
  const offset = vi.fn(() => rows);
  const query = {
    from: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset,
  };
  select.mockReturnValueOnce(query);
  select.mockReturnValueOnce({
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: () => [],
  });
  select.mockReturnValueOnce({
    from: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn(() => [{ total: 41 }]),
  });
  select.mockReturnValueOnce({ from: vi.fn().mockReturnThis(), orderBy: vi.fn(() => []) });
  expect(await readCatalog(2)).toEqual({
    categories: [],
    total: 41,
    pageSize: 20,
    canPublish: false,
    canImport: false,
    canCreate: false,
    items: rows.slice(0, 20).map((row) => ({ ...row, placements: [] })),
    hasNext: true,
  });
  expect(query.limit).toHaveBeenCalledWith(21);
  expect(offset).toHaveBeenCalledWith(20);
});
