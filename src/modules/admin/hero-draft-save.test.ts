import { expect, it, vi } from "vite-plus/test";
import {
  layoutHeroCategories,
  layoutHeroCategoryItems,
  products,
  productCategories,
  productLabels,
  contentEditEvents,
} from "@/lib/schema";
import { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";
import type { Transaction } from "@/infrastructure/database";
import { saveHeroDraft } from "./hero-draft-save";
import { heroSnapshot } from "./hero-draft";
vi.mock("@/modules/storefront/layout-order", async (original) => ({
  ...(await original<typeof import("@/modules/storefront/layout-order")>()),
  hasHomeLayoutOrder: async () => true,
}));
const data = {
  hero: [
    { id: 1, name: "手机" },
    { id: 2, name: "家电" },
  ],
  heroItems: [
    { id: 10, parentId: 1, type: HeroType.PRODUCT, associatedId: 100 },
    { id: 11, parentId: 1, type: HeroType.CATEGORY, associatedId: 200 },
    { id: 12, parentId: 1, type: HeroType.LABEL, associatedId: 300 },
    { id: 20, parentId: 2, type: HeroType.CATEGORY, associatedId: 500 },
  ],
};
function fixture(catalog = [[], [], []] as { id: number }[][]) {
  const selected = new Map<unknown, unknown[]>([
    [layoutHeroCategories, data.hero],
    [layoutHeroCategoryItems, data.heroItems],
    [products, catalog[0]],
    [productCategories, catalog[1]],
    [productLabels, catalog[2]],
  ]);
  const write = vi.fn();
  const tx = {
    select: () => ({
      from: (table: unknown) => {
        const rows = selected.get(table) ?? [];
        const query = { orderBy: () => query, for: async () => rows, where: () => rows };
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
it("拒绝过期快照、误遗漏入口和不存在的新增关联，写入前完成", async () => {
  const before = heroSnapshot(data);
  const { tx, write } = fixture();
  const stale = structuredClone(before);
  stale[0].items = [];
  expect((await saveHeroDraft(tx, 1, stale, before, [])).ok).toBe(false);
  expect((await saveHeroDraft(tx, 1, before, before.slice(1), [])).ok).toBe(false);
  const invalid = structuredClone(before);
  invalid[0].items.push({ type: HeroType.LABEL, id: 999 });
  expect((await saveHeroDraft(tx, 1, before, invalid, [])).ok).toBe(false);
  expect(write).not.toHaveBeenCalled();
});
it("同一入口关联顺序调整仅重写该入口关联行，保留其他入口和旧关联", async () => {
  const before = heroSnapshot(data);
  const draft = structuredClone(before);
  draft[0].items.reverse();
  const { tx, write } = fixture();
  expect((await saveHeroDraft(tx, 1, before, draft, [])).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutHeroCategoryItems],
  ]);
  expect(write.mock.calls).toContainEqual([
    "insert",
    layoutHeroCategoryItems,
    [
      { parentId: 1, type: HeroType.LABEL, associatedId: 300 },
      { parentId: 1, type: HeroType.CATEGORY, associatedId: 200 },
      { parentId: 1, type: HeroType.PRODUCT, associatedId: 100 },
    ],
  ]);
  expect(
    write.mock.calls.some(([, table]) =>
      [products, productCategories, productLabels].includes(table),
    ),
  ).toBe(false);
});
it("新入口、删除和排序同一事务提交，仅删除首页配置而不删除目录数据", async () => {
  const before = heroSnapshot(data);
  const draft = [
    before[1],
    {
      id: -1,
      name: "新品",
      items: [
        { type: HeroType.PRODUCT, id: 101 },
        { type: HeroType.CATEGORY, id: 201 },
        { type: HeroType.LABEL, id: 301 },
      ],
    },
  ];
  const { tx, write } = fixture([[{ id: 101 }], [{ id: 201 }], [{ id: 301 }]]);
  expect((await saveHeroDraft(tx, 1, before, draft, [1])).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutHeroCategoryItems],
    ["delete", layoutHeroCategories],
  ]);
  expect(write.mock.calls).toContainEqual([
    "insert",
    layoutHeroCategories,
    { name: "新品", translations: null },
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "order")).toHaveLength(2);
  expect(
    write.mock.calls.filter(([kind, table]) => kind === "insert" && table === contentEditEvents),
  ).toHaveLength(3);
  expect(
    write.mock.calls.some(([, table]) =>
      [products, productCategories, productLabels].includes(table),
    ),
  ).toBe(false);
});
