import { expect, it, vi } from "vite-plus/test";
import {
  banners,
  contentEditEvents,
  layoutBricks,
  layoutBrickTabs,
  layoutBrickTabItems,
  products,
} from "@/lib/schema";
import type { Transaction } from "@/infrastructure/database";
import { floorSnapshot } from "./floor-draft";
import { saveFloorDraft } from "./floor-draft-save";
import { BannerType, TargetType } from "@/enums/banner";

vi.mock("@/modules/storefront/layout-order", async (original) => ({
  ...(await original<typeof import("@/modules/storefront/layout-order")>()),
  hasHomeLayoutOrder: async () => true,
}));

const rows = {
  bricks: [
    { id: 1, name: "穿戴" },
    { id: 2, name: "电视" },
  ],
  tabs: [
    { id: 10, parentId: 1, name: "手表", keyword: null },
    { id: 11, parentId: 1, name: "耳机", keyword: null },
    { id: 20, parentId: 2, name: "电视", keyword: "" },
  ],
  tabItems: [
    { id: 100, parentId: 10, productId: 101 },
    { id: 101, parentId: 10, productId: 102 },
    { id: 200, parentId: 20, productId: 201 },
  ],
  ads: [
    {
      id: 1000,
      associatedId: 1,
      type: BannerType.HOME_BRICK,
      src: "/ad.jpg",
      href: "/products",
      target: TargetType.SELF,
      enabled: true,
    },
  ],
};
function transaction(productRows = [{ id: 101 }, { id: 102 }, { id: 201 }], fixture = rows) {
  const selected = new Map<unknown, unknown[]>([
    [layoutBricks, fixture.bricks],
    [layoutBrickTabs, fixture.tabs],
    [layoutBrickTabItems, fixture.tabItems],
    [banners, fixture.ads],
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
        return { $returningId: async () => [{ id: 999 }] };
      },
    }),
    execute: async (sql: unknown) => {
      write("order", sql);
    },
  } as unknown as Transaction;
  return { tx, write };
}

it("楼层草稿在写入之前拒绝过期快照和跨楼层窜改", async () => {
  const original = floorSnapshot(rows);
  const stale = structuredClone(original);
  stale[0].tabs[0].items = [];
  const { tx, write } = transaction();
  expect((await saveFloorDraft(tx, 1, stale, original)).ok).toBe(false);
  const moved = structuredClone(original);
  moved[1].tabs.push(moved[0].tabs.shift()!);
  expect((await saveFloorDraft(tx, 1, original, moved)).ok).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

it("楼层草稿只修改变更的商品关联，其它楼层、标签和广告保留", async () => {
  const original = floorSnapshot(rows);
  const draft = structuredClone(original);
  draft[0].tabs[0].items = [102, 101];
  const { tx, write } = transaction();
  expect((await saveFloorDraft(tx, 1, original, draft)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutBrickTabItems],
  ]);
  expect(
    write.mock.calls.filter(([kind, table]) => kind === "insert" && table === layoutBrickTabItems),
  ).toEqual([
    [
      "insert",
      layoutBrickTabItems,
      [
        { parentId: 10, productId: 102 },
        { parentId: 10, productId: 101 },
      ],
    ],
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "update" || kind === "order")).toHaveLength(
    0,
  );
  expect(
    write.mock.calls.filter(([kind, table]) => kind === "insert" && table === contentEditEvents),
  ).toHaveLength(2);
});

it("新标签、删除标签、标签顺序在同一个事务内写入", async () => {
  const original = floorSnapshot(rows);
  const draft = structuredClone(original);
  draft[0].tabs = [{ id: -1, name: "新品", keyword: "", items: [] }, draft[0].tabs[1]];
  const { tx, write } = transaction([{ id: 201 }]);
  expect((await saveFloorDraft(tx, 1, original, draft)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutBrickTabItems],
    ["delete", layoutBrickTabs],
  ]);
  expect(write.mock.calls).toContainEqual([
    "insert",
    layoutBrickTabs,
    { parentId: 1, name: "新品", keyword: "", translations: null },
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "order")).toHaveLength(2);
});

it("整楼层删除必须明确声明，且只删除该楼层的配置及关联", async () => {
  const original = floorSnapshot(rows);
  const draft = original.slice(1);
  const { tx, write } = transaction([{ id: 201 }]);
  expect((await saveFloorDraft(tx, 1, original, draft)).ok).toBe(false);
  expect(write).not.toHaveBeenCalled();
  expect((await saveFloorDraft(tx, 1, original, draft, [1])).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "delete")).toEqual([
    ["delete", layoutBrickTabItems],
    ["delete", layoutBrickTabs],
    ["delete", banners],
    ["delete", layoutBricks],
  ]);
  expect(write.mock.calls.some(([, table]) => table === products)).toBe(false);
});
it("楼层最多两张广告，第三张在任何写入前被拒绝", async () => {
  const original = floorSnapshot(rows);
  const draft = structuredClone(original);
  draft[0].ads.push({ ...draft[0].ads[0], id: -1 }, { ...draft[0].ads[0], id: -2 });
  const { tx, write } = transaction();
  expect((await saveFloorDraft(tx, 1, original, draft)).ok).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

it("旧楼层超过两张广告不自动删除、不阻碍无关改动，并允许主动减少至两张", async () => {
  const legacy = {
    ...rows,
    ads: [...rows.ads, { ...rows.ads[0], id: 1001 }, { ...rows.ads[0], id: 1002 }],
  };
  const original = floorSnapshot(legacy);
  const draft = structuredClone(original);
  draft[0].name = "智能穿戴";
  const first = transaction([], legacy);
  expect((await saveFloorDraft(first.tx, 1, original, draft)).ok).toBe(true);
  expect(first.write.mock.calls.some(([, table]) => table === banners)).toBe(false);
  const reduced = structuredClone(original);
  reduced[0].ads = reduced[0].ads.slice(0, 2);
  const second = transaction([], legacy);
  expect((await saveFloorDraft(second.tx, 1, original, reduced)).ok).toBe(true);
  expect(
    second.write.mock.calls.filter(([kind, table]) => kind === "delete" && table === banners),
  ).toHaveLength(1);
});

it("floor and tab translations save independently without changing navigation keyword", async () => {
  const before = floorSnapshot(rows),
    draft = structuredClone(before),
    { tx, write } = transaction();
  draft[0].translations = { en: { name: "Wearables" } };
  draft[0].tabs[0].translations = { ar: { name: "ساعات" } };
  expect((await saveFloorDraft(tx, 1, before, draft)).ok).toBe(true);
  expect(write.mock.calls.filter(([kind]) => kind === "update")).toEqual([
    ["update", layoutBricks, { name: "穿戴", translations: { en: { name: "Wearables" } } }],
    [
      "update",
      layoutBrickTabs,
      { name: "手表", keyword: "", translations: { ar: { name: "ساعات" } } },
    ],
  ]);
  expect(write.mock.calls.filter(([kind]) => kind === "delete" || kind === "order")).toHaveLength(
    0,
  );
});
