import { expect, it, vi } from "vite-plus/test";
import { contentEditEvents, layoutHeaderNavs, layoutHeaderNavItems, products } from "@/lib/schema";
import type { Transaction } from "@/infrastructure/database";
import { navigationSnapshot, type DraftNavigation } from "./navigation-draft";
import { saveNavigationDraft } from "./navigation-draft-save";
vi.mock("@/modules/storefront/layout-order", async (original) => ({
  ...(await original<typeof import("@/modules/storefront/layout-order")>()),
  hasHomeLayoutOrder: async () => true,
}));
const records = {
  navs: [
    { id: 1, name: "手机", href: null },
    { id: 2, name: "服务", href: "/search" },
    { id: 3, name: "平板", href: null },
  ],
  navItems: [
    { id: 10, parentId: 1, productId: 101 },
    { id: 11, parentId: 1, productId: 102 },
    { id: 30, parentId: 3, productId: 301 },
  ],
};
function fixture(productRows: { id: number }[] = []) {
  const selected = new Map<unknown, unknown[]>([
    [layoutHeaderNavs, records.navs],
    [layoutHeaderNavItems, records.navItems],
    [products, productRows],
  ]);
  const write = vi.fn();
  const tx = {
    select: () => ({
      from: (table: unknown) => {
        const data = selected.get(table) ?? [];
        const query = {
          orderBy: () => query,
          where: () => (table === products ? data : query),
          for: async () => data,
        };
        return query;
      },
    }),
    delete: (table: unknown) => ({
      where: async () => {
        write("delete", table);
      },
    }),
    update: (table: unknown) => ({
      set: (value: unknown) => ({
        where: async () => {
          write("update", table, value);
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (value: unknown) => {
        write("insert", table, value);
        return { $returningId: async () => [{ id: 99 }] };
      },
    }),
    execute: async (sql: unknown) => {
      write("order", sql);
    },
  } as unknown as Transaction;
  return { tx, write };
}
const valid = (item: DraftNavigation) =>
  Boolean(item.href) !== Boolean(item.items.length) &&
  item.items.length <= 6 &&
  new Set(item.items).size === item.items.length;
it("拒绝过期快照、误遗漏导航和无效导航类型，全部在写入前完成", async () => {
  const before = navigationSnapshot(records);
  const { tx, write } = fixture();
  const stale = structuredClone(before);
  stale[0].name = "旧名称";
  expect((await saveNavigationDraft(tx, 1, stale, before, [], valid)).ok).toBe(false);
  expect((await saveNavigationDraft(tx, 1, before, before.slice(1), [], valid)).ok).toBe(false);
  const invalid = structuredClone(before);
  invalid[0].href = "/search";
  expect((await saveNavigationDraft(tx, 1, before, invalid, [], valid)).ok).toBe(false);
  expect(write).not.toHaveBeenCalled();
});
it("同一导航商品关联排序只改对应关联行，旧商品不重新校验", async () => {
  const before = navigationSnapshot(records);
  const { tx, write } = fixture();
  const draft = structuredClone(before);
  draft[0].items = [102, 101];
  expect((await saveNavigationDraft(tx, 1, before, draft, [], valid)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutHeaderNavItems],
  ]);
  expect(
    write.mock.calls.filter(([kind, table]) => kind === "insert" && table === layoutHeaderNavItems),
  ).toEqual([
    [
      "insert",
      layoutHeaderNavItems,
      [
        { parentId: 1, productId: 102 },
        { parentId: 1, productId: 101 },
      ],
    ],
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "update" || kind === "order")).toHaveLength(
    0,
  );
});
it("新增、删除与全局导航排序一起提交，删除不触及商品", async () => {
  const before = navigationSnapshot(records);
  const { tx, write } = fixture([{ id: 501 }]);
  const draft = [before[2], { id: -1, name: "新品", href: null, items: [501] }, before[0]];
  expect((await saveNavigationDraft(tx, 1, before, draft, [2], valid)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutHeaderNavItems],
    ["delete", layoutHeaderNavs],
  ]);
  expect(write.mock.calls).toContainEqual([
    "insert",
    layoutHeaderNavs,
    { name: "新品", href: null, translations: null },
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "order")).toHaveLength(3);
  expect(write.mock.calls.some(([, table]) => table === products)).toBe(false);
  expect(
    write.mock.calls.filter(([kind, table]) => kind === "insert" && table === contentEditEvents),
  ).toHaveLength(4);
});

it("only translated name changes persist without reordering or rewriting items", async () => {
  const before = navigationSnapshot(records),
    draft = structuredClone(before),
    { tx, write } = fixture();
  draft[0].translations = { en: { name: "Phones" }, ar: { name: "هواتف" } };
  expect((await saveNavigationDraft(tx, 1, before, draft, [], valid)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "update")).toEqual([
    [
      "update",
      layoutHeaderNavs,
      { name: "手机", href: null, translations: { en: { name: "Phones" }, ar: { name: "هواتف" } } },
    ],
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "delete" || kind === "order")).toHaveLength(
    0,
  );
});
