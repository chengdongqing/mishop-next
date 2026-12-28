// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { readHomeContent } from "@/modules/admin/content";
import FloorVisualEditor from "./floor-visual-editor";
import { updateContent } from "./actions";

vi.mock("./actions", () => ({
  updateContent: vi.fn(),
  findHomeProducts: vi.fn(),
  findBannerProducts: vi.fn(),
}));
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({
  useResolvedAdminAppearance: () => "light",
}));

it("楼层标签页商品、标签删除只修改草稿，取消恢复原状，保存才提交", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  vi.mocked(updateContent).mockClear();
  vi.mocked(updateContent).mockResolvedValue({ ok: true, data: undefined });
  const data = {
    bricks: [{ id: 1, name: "手机" }],
    tabs: [
      { id: 10, parentId: 1, name: "旗舰", keyword: "" },
      { id: 11, parentId: 1, name: "入门", keyword: "" },
    ],
    ads: [],
    tabItems: [
      { parentId: 10, productId: 100 },
      { parentId: 11, productId: 101 },
    ],
    productOptions: [
      { id: 100, name: "旗舰机", pictureUrl: null },
      { id: 101, name: "入门机", pictureUrl: null },
    ],
  } as unknown as Awaited<ReturnType<typeof readHomeContent>>;
  try {
    await act(async () => root.render(<FloorVisualEditor data={data} destinations={[]} />));
    expect(host.textContent).toContain("旗舰机");
    expect(host.textContent).not.toContain("入门机");
    const next = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent === "入门",
    );
    await act(async () => next!.click());
    expect(host.textContent).toContain("入门机");
    expect(host.textContent).not.toContain("旗舰机");
    const remove = Array.from(host.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label")?.includes("移除关联 入门机"),
    );
    await act(async () => remove!.click());
    expect(updateContent).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain("入门机");
    const click = async (element: HTMLButtonElement | null) => act(async () => element!.click());
    const dialog = (label: string) =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"] button[aria-label="' + label + '"]',
        ),
      ).at(-1) ?? null;
    await click(host.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(host.textContent).toContain("入门机");
    expect(updateContent).not.toHaveBeenCalled();
    await click(host.querySelector('button[aria-label="删除 手机"]'));
    expect(Array.from(document.querySelectorAll('[role="dialog"]')).at(-1)?.textContent).toContain(
      "不会删除商品本身",
    );
    await click(dialog("删除"));
    expect(host.textContent).not.toContain("入门机");
    expect(updateContent).not.toHaveBeenCalled();
    await click(host.querySelector('button[aria-label="取消"]'));
    await click(dialog("确认"));
    expect(host.textContent).toContain("入门机");
    const changeText = async (input: HTMLInputElement, value: string, key: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          input,
          value,
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () =>
        input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })),
      );
    };
    // Keyboard edit button and Escape must not change the draft.
    await click(host.querySelector('button[aria-label="修改名称 手机"]'));
    await changeText(host.querySelector('input[aria-label="修改名称 手机"]')!, "手机新", "Escape");
    expect(host.textContent).not.toContain("手机新");
    // Double-click the peer tab, then Enter saves its text only in the local draft.
    const peer = Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent === "入门",
    )!;
    await act(async () => peer.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    await changeText(host.querySelector('input[aria-label="修改名称 入门"]')!, "基础", "Enter");
    expect(host.textContent).toContain("基础");
    expect(updateContent).not.toHaveBeenCalled();
    await click(host.querySelector('button[aria-label="移除关联 入门机"]'));
    await click(host.querySelector('button[aria-label="删除 旗舰"]'));
    await click(dialog("删除"));
    expect(updateContent).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain("旗舰");
    await click(host.querySelector('button[aria-label="保存"]'));
    expect(updateContent).toHaveBeenCalledTimes(1);
    expect(updateContent).toHaveBeenCalledWith({
      kind: "floorDraft",
      action: "save",
      deletedFloorIds: [],
      expected: [
        {
          id: 1,
          name: "手机",
          ads: [],
          tabs: [
            { id: 10, name: "旗舰", keyword: "", items: [100] },
            { id: 11, name: "入门", keyword: "", items: [101] },
          ],
        },
      ],
      draft: [
        { id: 1, name: "手机", ads: [], tabs: [{ id: 11, name: "基础", keyword: "", items: [] }] },
      ],
    });
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
