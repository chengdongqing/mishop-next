// @vitest-environment jsdom
import { beforeEach, expect, it } from "vite-plus/test";
import {
  readSessionDynamicLibrary,
  readSessionDynamicPage,
  saveSessionDynamicPage,
  bindSessionDynamicPage,
  deleteSessionDynamicPage,
  type DynamicPageDraft,
} from "./drafts";
const draft: DynamicPageDraft = {
  name: "共享故事",
  source: "<section>hello</section>",
  format: "html",
  customCss: "section{color:red}",
  tailwind: false,
};
beforeEach(() => sessionStorage.clear());
it("共享草稿由本地序列分配数字标识，引用计数与删除保护", () => {
  expect(readSessionDynamicLibrary(sessionStorage, 9)).toEqual({ items: [], selected: null });
  const saved = saveSessionDynamicPage(sessionStorage, 9, draft);
  const id = saved.savedId;
  expect(id).toBe(1);
  expect(saved.selected).toBe(id);
  const other = readSessionDynamicLibrary(sessionStorage, 10);
  expect(other.items[0]).toMatchObject({ id, name: draft.name, references: 1 });
  expect(other.selected).toBeNull();
  expect(bindSessionDynamicPage(sessionStorage, 10, id).selected).toBe(id);
  expect(readSessionDynamicLibrary(sessionStorage, 9).items[0].references).toBe(2);
  expect(() => deleteSessionDynamicPage(sessionStorage, id)).toThrow("referenced");
  bindSessionDynamicPage(sessionStorage, 9, null);
  bindSessionDynamicPage(sessionStorage, 10, null);
  expect(deleteSessionDynamicPage(sessionStorage, id).items).toHaveLength(0);
  // No reuse after deletion.
  expect(saveSessionDynamicPage(sessionStorage, undefined, draft).savedId).toBe(2);
});
it("编辑同一资源不另建；复制无 id 时分配新的数字", () => {
  const id = saveSessionDynamicPage(sessionStorage, undefined, draft).savedId;
  expect(() => saveSessionDynamicPage(sessionStorage, undefined, { ...draft, id: 999 })).toThrow(
    "conflict",
  );
  saveSessionDynamicPage(sessionStorage, undefined, { ...draft, id, name: "改名" });
  expect(readSessionDynamicLibrary(sessionStorage).items).toHaveLength(1);
  expect(readSessionDynamicPage(sessionStorage, id)?.name).toBe("改名");
  expect(
    saveSessionDynamicPage(sessionStorage, undefined, { ...draft, name: "副本" }).savedId,
  ).toBe(2);
  expect(readSessionDynamicLibrary(sessionStorage).items).toHaveLength(2);
});
it("仅本地兼容原 prototype UUID，映射为数字，旧值不被覆盖", () => {
  const previous = { ...draft, id: "99240eaa-4938-4f62-9261-69fc06359314" };
  const oldKey = "mishop:dynamic-page-drafts:v1:42";
  const raw = JSON.stringify({ drafts: [previous], selected: previous.id });
  sessionStorage.setItem(oldKey, raw);
  const id = readSessionDynamicLibrary(sessionStorage, 42).selected!;
  expect(id).toBe(1);
  expect(readSessionDynamicLibrary(sessionStorage, 43).items[0].name).toBe(draft.name);
  saveSessionDynamicPage(sessionStorage, undefined, { ...draft, id, name: "迁移后改名" });
  expect(readSessionDynamicPage(sessionStorage, id)?.name).toBe("迁移后改名");
  expect(sessionStorage.getItem(oldKey)).toBe(raw);
});
