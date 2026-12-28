// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { readHomeContent } from "@/modules/admin/content";
import NavigationVisualEditor from "./navigation-visual-editor";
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

it("选中导航显示对应内容，新增/移除/改名/删除只修改草稿，顶部保存一次提交", async () => {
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
  header.id = "home-nav-actions";
  const root = createRoot(host);
  vi.mocked(updateContent).mockClear();
  vi.mocked(updateContent).mockResolvedValue({ ok: true, data: undefined });
  const data = {
    navs: [
      { id: 1, name: "手机", href: null },
      { id: 2, name: "帮助", href: "/search" },
    ],
    navItems: [
      { parentId: 1, productId: 100 },
      { parentId: 1, productId: 101 },
    ],
    productOptions: [
      { id: 100, name: "旗舰手机", pictureUrl: null, price: "1999" },
      { id: 101, name: "入门手机", pictureUrl: null, price: "999" },
    ],
  } as unknown as Awaited<ReturnType<typeof readHomeContent>>;
  const click = async (e: HTMLButtonElement | null) => act(async () => e!.click());
  const dialog = (label: string) =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button[aria-label="' + label + '"]',
      ),
    ).at(-1) ?? null;
  const tab = (name: string) =>
    Array.from(host.querySelectorAll("button")).find((item) => item.textContent === name)!;
  const inputValue = async (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  try {
    await act(async () =>
      root.render(
        <NavigationVisualEditor
          data={data}
          destinations={[{ value: "/search", label: "全部商品" }]}
        />,
      ),
    );
    expect(host.textContent).toContain("旗舰手机");
    await act(async () =>
      host.querySelector<HTMLInputElement>('input[type="radio"][value="link"]')!.click(),
    );
    expect(host.textContent).not.toContain("旗舰手机");
    await act(async () =>
      host.querySelector<HTMLInputElement>('input[type="radio"][value="products"]')!.click(),
    );
    expect(host.textContent).toContain("旗舰手机");
    expect(updateContent).not.toHaveBeenCalled();
    expect(header.querySelector('button[aria-label="保存"]')).toBeNull();
    await click(tab("帮助"));
    expect(host.textContent).not.toContain("旗舰手机");
    expect(host.querySelector('input[aria-label="最终链接"]')).not.toBeNull();
    await click(host.querySelector('button[aria-label="删除 帮助"]'));
    await click(dialog("删除"));
    expect(updateContent).not.toHaveBeenCalled();
    expect(header.querySelector('button[aria-label="保存"]')).not.toBeNull();
    await click(header.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(tab("帮助")).not.toBeNull();
    // A new navigation can be staged, then discarded without data writes.
    await click(host.querySelector('button[aria-label="新增导航"]'));
    await inputValue(document.querySelector('[role="dialog"] input[type="text"]')!, "测试导航");
    await click(dialog("确认"));
    expect(tab("测试导航")).not.toBeNull();
    expect(updateContent).not.toHaveBeenCalled();
    await click(header.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(tab("测试导航")).toBeUndefined();
    await click(tab("手机"));
    await click(host.querySelector('button[aria-label="移除关联 入门手机"]'));
    await act(async () => tab("手机").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    const rename = host.querySelector<HTMLInputElement>('input[aria-label="修改名称 手机"]')!;
    await inputValue(rename, "数码");
    await act(async () =>
      rename.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
    );
    expect(tab("数码")).not.toBeNull();
    expect(updateContent).not.toHaveBeenCalled();
    await click(tab("帮助"));
    await click(host.querySelector('button[aria-label="删除 帮助"]'));
    await click(dialog("删除"));
    expect(updateContent).not.toHaveBeenCalled();
    await click(header.querySelector('button[aria-label="保存"]'));
    expect(updateContent).toHaveBeenCalledTimes(1);
    expect(updateContent).toHaveBeenCalledWith({
      kind: "navDraft",
      action: "save",
      expected: [
        { id: 1, name: "手机", href: null, items: [100, 101] },
        { id: 2, name: "帮助", href: "/search", items: [] },
      ],
      draft: [{ id: 1, name: "数码", href: null, items: [100] }],
      deletedIds: [2],
    });
  } finally {
    await act(async () => root.unmount());
    host.remove();
    header.remove();
    vi.unstubAllGlobals();
  }
});
