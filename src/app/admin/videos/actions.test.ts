import { beforeEach, expect, it, vi } from "vite-plus/test";
import { adminReaders, banners, contentEditEvents, videos } from "@/lib/schema";
import { updateContent } from "../home/actions";
import { parseVideoView, videoListHref } from "./query";

const mocks = vi.hoisted(() => ({
  tx: vi.fn(),
  tag: vi.fn(),
  path: vi.fn(),
  publish: vi.fn(),
  user: vi.fn(),
}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({ transaction: mocks.tx }) }));
vi.mock("@/modules/auth/session", () => ({ currentUserId: mocks.user }));
vi.mock("@/modules/admin/catalog", () => ({ requireCatalogReader: vi.fn() }));
vi.mock("@/infrastructure/realtime", () => ({ publishRealtime: mocks.publish }));
vi.mock("@/modules/storefront/product-revalidation", () => ({
  revalidateProductPresentation: vi.fn(),
}));
vi.mock("next/cache", () => ({ updateTag: mocks.tag, revalidatePath: mocks.path }));
const video = {
  id: 8,
  title: "演示",
  enabled: true,
  sortNo: 0,
  description: null,
  videoUrl: "/shared.mp4",
  coverUrl: "/cover.jpg",
};
const remove = { kind: "video", id: 8, action: "delete", expected: video };
const order = { kind: "video", action: "reorder", before: [8, 9], after: [9, 8] };
const audit = vi.fn(),
  write = vi.fn(),
  del = vi.fn();
function database(allowed = true, rows = [video, { ...video, id: 9 }]) {
  const tx = {
    select: () => ({
      from: (table: unknown) => {
        const query = {
          where: () => query,
          orderBy: () => query,
          for: () => (table === adminReaders ? [{ allowed }] : rows),
        };
        return query;
      },
    }),
    update: (table: unknown) => ({
      set: (value: unknown) => ({ where: () => write(table, value) }),
    }),
    delete: (table: unknown) => ({ where: () => del(table) }),
    insert: (table: unknown) => ({ values: (value: unknown) => audit(table, value) }),
  };
  mocks.tx.mockImplementation((fn) => fn(tx));
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue(42);
  database();
});
it("拒绝无会话、无权限、过期快照与局部或重复排序，不触发失效", async () => {
  mocks.user.mockResolvedValueOnce(null);
  expect((await updateContent(remove)).ok).toBe(false);
  expect(mocks.tx).not.toHaveBeenCalled();
  database(false);
  for (const command of [remove, order, { ...remove, action: "toggle" }])
    expect((await updateContent(command)).ok).toBe(false);
  database();
  for (const command of [
    { ...remove, expected: { ...video, title: "旧标题" } },
    { ...order, before: [9, 8] },
    { ...order, after: [8, 8] },
    { ...order, after: [9] },
    { ...order, after: [9, 10] },
  ])
    expect((await updateContent(command)).ok).toBe(false);
  expect(del).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(audit).not.toHaveBeenCalled();
  expect(mocks.publish).not.toHaveBeenCalled();
  expect(mocks.tag).not.toHaveBeenCalled();
});
it("只删视频记录，记录审计并失效首页、视频页和实时订阅", async () => {
  expect((await updateContent(remove)).ok).toBe(true);
  expect(del).toHaveBeenCalledExactlyOnceWith(videos);
  expect(audit).toHaveBeenCalledExactlyOnceWith(
    contentEditEvents,
    expect.objectContaining({
      resource: "video",
      actorId: 42,
      resourceId: 8,
      beforeData: video,
      afterData: { action: "delete" },
    }),
  );
  expect(mocks.tag).toHaveBeenCalledWith("shop:videos");
  expect(mocks.path).toHaveBeenCalledWith("/[locale]/videos", "page");
  expect(mocks.path).toHaveBeenCalledWith("/[locale]", "page");
  expect(mocks.path).toHaveBeenCalledWith("/admin/videos");
  expect(mocks.publish).toHaveBeenCalledExactlyOnceWith({ topic: "storefront" });
});
it("切换仅更新启用字段，重排在单个事务中写入新位置", async () => {
  expect((await updateContent({ ...remove, action: "toggle" })).ok).toBe(true);
  expect(write).toHaveBeenCalledExactlyOnceWith(videos, { enabled: false });
  expect((await updateContent(order)).ok).toBe(true);
  expect(mocks.tx).toHaveBeenCalledTimes(2);
  expect(audit).toHaveBeenLastCalledWith(contentEditEvents, [
    expect.objectContaining({ resourceId: 8, afterData: { action: "reorder", sortNo: 1 } }),
  ]);
  expect(mocks.publish).toHaveBeenCalledTimes(2);
});
it("审计失败时事务报错且不广播成功", async () => {
  audit.mockRejectedValueOnce(new Error("rollback"));
  expect((await updateContent(remove)).ok).toBe(false);
  expect(mocks.publish).not.toHaveBeenCalled();
  expect(mocks.tag).not.toHaveBeenCalled();
});
it("筛选保留关键词并忽略旧分页参数", () => {
  const { view } = parseVideoView({ q: " A & B ", filter: "disabled", page: "5" });
  expect(videoListHref(view)).toBe("/admin/videos?q=A+%26+B&filter=disabled");
  expect(videoListHref({ ...view, keyword: "" })).toBe("/admin/videos?filter=disabled");
});

it("筛选重排复用原排序值，不改隐藏项或其他页", async () => {
  database(
    true,
    [8, 9, 10, 11].map((id) => ({ ...video, id, sortNo: id * 10 })),
  );
  expect(
    (await updateContent({ ...order, before: [8, 9, 10, 11], after: [10, 9, 8, 11] })).ok,
  ).toBe(true);
  expect(audit).toHaveBeenCalledExactlyOnceWith(contentEditEvents, [
    expect.objectContaining({ resourceId: 8, afterData: { action: "reorder", sortNo: 100 } }),
    expect.objectContaining({ resourceId: 10, afterData: { action: "reorder", sortNo: 80 } }),
  ]);
});

it("轮播广告重排使用广告表，保持展示位置与状态", async () => {
  const first = { ...video, type: "home_hero", sortNo: 0 };
  const second = { ...video, id: 9, type: "home_hero", sortNo: 1 };
  database(true, [first, second]);
  const command = { kind: "banner", action: "reorder", before: [8, 9], after: [9, 8] };
  expect((await updateContent(command)).ok).toBe(true);
  expect(write.mock.calls).toEqual([
    [banners, { sortNo: 1 }],
    [banners, { sortNo: 0 }],
  ]);
  expect(mocks.publish).toHaveBeenCalledWith({ topic: "storefront" });
  expect((await updateContent({ ...command, before: [9, 8] })).ok).toBe(false);
  database(true, [first, { ...second, type: "home_banner" }]);
  expect((await updateContent(command)).ok).toBe(false);
});
