// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { readHomeContent } from "@/modules/admin/content";
import { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";
import HeroVisualEditor from "./hero-visual-editor";
import { updateContent } from "./actions";
vi.mock("./actions", () => ({
  updateContent: vi.fn(),
  findHomeProducts: vi.fn(),
  findBannerProducts: vi.fn(),
}));
vi.mock("next-intl", async (original) => ({
  ...(await original<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
it("分类入口切换保留草稿，新增/删除/改名均不写入，顶部保存一次提交", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const header = document.body.appendChild(document.createElement("div"));
  header.id = "home-hero-actions";
  const root = createRoot(host);
  vi.mocked(updateContent).mockClear();
  vi.mocked(updateContent).mockResolvedValue({ ok: true, data: undefined });
  const data = {
    hero: [
      { id: 1, name: "手机" },
      { id: 2, name: "家电" },
    ],
    heroItems: [
      { parentId: 1, type: HeroType.PRODUCT, associatedId: 100 },
      { parentId: 1, type: HeroType.CATEGORY, associatedId: 200 },
      { parentId: 1, type: HeroType.LABEL, associatedId: 300 },
      { parentId: 2, type: HeroType.PRODUCT, associatedId: 500 },
    ],
    productOptions: [
      { id: 100, name: "旗舰手机", pictureUrl: null },
      { id: 500, name: "冰箱", pictureUrl: null },
    ],
    categoryOptions: [{ id: 200, name: "手机分类", parentId: 0, pictureUrl: null }],
    labelOptions: [{ id: 300, name: "旗舰标签", parentId: 200, pictureUrl: null }],
  } as unknown as Awaited<ReturnType<typeof readHomeContent>>;
  const click = async (element: HTMLButtonElement | null) => act(async () => element!.click());
  const dialog = (label: string) =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button[aria-label="' + label + '"]',
      ),
    ).at(-1) ?? null;
  const category = (name: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) =>
        button.querySelector("span")?.textContent === name && button.hasAttribute("aria-pressed"),
    )!;
  const setText = async (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  try {
    await act(async () => root.render(<HeroVisualEditor data={data} />));
    expect(host.textContent).toContain("旗舰手机");
    await click(host.querySelector('button[aria-label="移除关联 手机分类"]'));
    await click(category("家电"));
    expect(host.textContent).toContain("冰箱");
    await click(category("手机"));
    expect(host.textContent).not.toContain("手机分类");
    expect(updateContent).not.toHaveBeenCalled();
    await click(header.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(host.textContent).toContain("手机分类");
    await click(host.querySelector('button[aria-label="新增分类入口"]'));
    await setText(document.querySelector('[role="dialog"] input[type="text"]')!, "新入口");
    await click(dialog("确认"));
    expect(category("新入口")).not.toBeUndefined();
    expect(updateContent).not.toHaveBeenCalled();
    await click(header.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(category("新入口")).toBeUndefined();
    await click(category("手机"));
    await act(async () =>
      category("手机").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })),
    );
    const input = host.querySelector<HTMLInputElement>('input[aria-label="修改名称 手机"]')!;
    await setText(input, "数码");
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
    );
    expect(category("数码")).not.toBeUndefined();
    await click(host.querySelector('button[aria-label="移除关联 旗舰标签"]'));
    await click(category("家电"));
    await click(host.querySelector('button[aria-label="删除 家电"]'));
    expect(Array.from(document.querySelectorAll('[role="dialog"]')).at(-1)?.textContent).toContain(
      "不会删除商品、分类或标签本身",
    );
    await click(dialog("删除"));
    expect(updateContent).not.toHaveBeenCalled();
    await click(header.querySelector('button[aria-label="保存"]'));
    expect(updateContent).toHaveBeenCalledTimes(1);
    expect(updateContent).toHaveBeenCalledWith({
      kind: "heroDraft",
      action: "save",
      expected: [
        {
          id: 1,
          name: "手机",
          items: [
            { type: HeroType.PRODUCT, id: 100 },
            { type: HeroType.CATEGORY, id: 200 },
            { type: HeroType.LABEL, id: 300 },
          ],
        },
        { id: 2, name: "家电", items: [{ type: HeroType.PRODUCT, id: 500 }] },
      ],
      draft: [
        {
          id: 1,
          name: "数码",
          items: [
            { type: HeroType.PRODUCT, id: 100 },
            { type: HeroType.CATEGORY, id: 200 },
          ],
        },
      ],
      deletedIds: [2],
    });
  } finally {
    await act(async () => root.unmount());
    host.remove();
    header.remove();
    vi.unstubAllGlobals();
  }
});
