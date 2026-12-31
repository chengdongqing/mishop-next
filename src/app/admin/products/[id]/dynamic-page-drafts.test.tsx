// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import DynamicEditorRoute from "../dynamic-details/editor-route";
// jsdom has no Next chunk preloader or isolated browser Worker runtime.
vi.mock("next/dynamic", async () => {
  const editor = await import("./dynamic-page-editor");
  return { default: () => editor.default };
});
vi.mock("@/modules/admin/dynamic-page/preview", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/admin/dynamic-page/preview")>();
  return {
    ...actual,
    buildDynamicPreview: vi.fn(async () => ({ js: "", css: "", html: "<p>Fixture</p>" })),
  };
});
const nav = vi.hoisted(() => ({ replace: vi.fn(), documentReplace: vi.fn() }));
vi.mock("../dynamic-details/return", () => ({ returnFromDynamicEditor: nav.documentReplace }));
vi.mock("next/navigation", () => ({
  useRouter: () => nav,
  usePathname: () => "/admin/products/dynamic-details/new",
}));
import { readSessionDynamicLibrary } from "@/modules/admin/dynamic-page/drafts";

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
import { readDynamicPageLibrary, storeDynamicPageDraft } from "./dynamic-page-actions";
vi.mock("./dynamic-page-actions", () => ({
  readDynamicPageLibrary: vi.fn(),
  storeDynamicPageDraft: vi.fn(),
  readDynamicPageDraft: vi.fn(),
  bindDynamicPageDraft: vi.fn(),
  deleteDynamicPageDraft: vi.fn(),
}));

it("独立非弹窗编辑路由保存后返回商品详情并自动关联，直接编辑路由恢复内容", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            compiler: "worker",
            runtime: "runtime",
            theme: "",
            samples: {
              watch: "example",
              speaker: "example",
              fragrance: "example",
              xiaomi: "example",
              iphone: "example",
              yu7: "example",
            },
          }),
        ),
    ),
  );
  sessionStorage.clear();
  localStorage.setItem(
    "mishop:admin:dynamic-code-editor:v1:42",
    JSON.stringify({ fontSize: 14, autoBuild: false }),
  );
  vi.stubEnv("NODE_ENV", "development");
  vi.mocked(readDynamicPageLibrary).mockResolvedValue({ ok: false, error: "not_configured" });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const click = async (text: string) => {
    const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (btn) => btn.textContent?.replace(/\s/g, "") === text.replace(/\s/g, "") && !btn.disabled,
    );
    expect(button).toBeDefined();
    await act(async () => button!.click());
  };
  const input = async (label: string, value: string) => {
    const el = document.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')!;
    expect(el).not.toBeNull();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  try {
    await act(async () => root.render(<DynamicEditorRoute adminUserId={42} productId={42} />));
    expect(document.querySelector("[data-dynamic-page-editor]")).not.toBeNull();
    expect(document.querySelector("[data-dynamic-editor-route]")).not.toBeNull();
    expect(document.querySelector("[data-editor-dialog]")).toBeNull();
    const originalTheme = document.documentElement.dataset.mishopAdminTheme;
    const toggle = document.querySelector<HTMLButtonElement>(
      'button[aria-label="切换代码深色模式"]',
    )!;
    expect(toggle).not.toBeNull();
    await act(async () => toggle.click());
    expect(
      document.querySelector("[data-dynamic-code-theme]")?.getAttribute("data-dynamic-code-theme"),
    ).toBe("dark");
    expect(document.documentElement.dataset.mishopAdminTheme).toBe(originalTheme);
    expect(
      JSON.parse(localStorage.getItem("mishop:admin:dynamic-code-editor:v1:42") ?? "null")
        .appearance,
    ).toBe("dark");
    const fontControl = document.querySelector<HTMLButtonElement>('button[aria-label="字号"]')!;
    await act(async () => fontControl.click());
    const increment = document.querySelector<HTMLButtonElement>('button[aria-label="增大字号"]')!;
    expect(increment).not.toBeNull();
    await act(async () => increment.click());
    expect(
      document.querySelector<HTMLTextAreaElement>("textarea[data-dynamic-source-input]")?.style
        .fontSize,
    ).toBe("15px");
    expect(
      JSON.parse(localStorage.getItem("mishop:admin:dynamic-code-editor:v1:42") ?? "null").fontSize,
    ).toBe(15);
    const format = host.querySelector('[aria-label="源文件格式"]')!.closest(".ant-select")!;
    await act(async () => format.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
    const htmlOption = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
      (el) => el.textContent === "HTML",
    )!;
    expect(htmlOption).toBeDefined();
    await act(async () => htmlOption.click());
    await input("模板名称", "测试动态详情");
    await click("保存");
    expect(nav.documentReplace).toHaveBeenCalledWith("/admin/products/42");
    const collection = readSessionDynamicLibrary(sessionStorage, 42);
    expect(collection.items[0].name).toBe("测试动态详情");
    expect(collection.selected).toBe(collection.items[0].id);
    expect(readSessionDynamicLibrary(sessionStorage, 43).items[0].id).toBe(collection.selected);
    // Direct existing route restores source (mount fresh as Next page navigation).
    await act(async () =>
      root.render(
        <DynamicEditorRoute
          key="existing"
          adminUserId={42}
          id={collection.selected!}
          productId={42}
        />,
      ),
    );
    expect(document.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')?.value).toBe(
      "测试动态详情",
    );
    expect(
      document.querySelector("[data-dynamic-code-theme]")?.getAttribute("data-dynamic-code-theme"),
    ).toBe("dark");
    expect(
      document.querySelector<HTMLTextAreaElement>("textarea[data-dynamic-source-input]")?.style
        .fontSize,
    ).toBe("15px");
    expect(
      document.querySelector<HTMLTextAreaElement>('textarea[aria-label="源代码"]')?.value,
    ).toContain("Product story");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("配置数据库时保存走授权服务端操作，直接选中新记录，不写会话草稿", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            compiler: "worker",
            runtime: "runtime",
            theme: "",
            samples: {
              watch: "example",
              speaker: "example",
              fragrance: "example",
              xiaomi: "example",
              iphone: "example",
              yu7: "example",
            },
          }),
        ),
    ),
  );
  vi.mocked(readDynamicPageLibrary).mockResolvedValue({
    ok: true,
    data: { items: [], selected: null },
  });
  vi.mocked(storeDynamicPageDraft).mockImplementation(async (_productId, input) => {
    const draft = input as import("@/modules/admin/dynamic-page/contracts").DynamicPageDraft;
    expect(draft.id).toBeUndefined();
    const data = { ...draft, id: 77, revision: 1, published: true, references: 1 };
    vi.mocked(readDynamicPageLibrary).mockResolvedValue({
      ok: true,
      data: {
        items: [
          {
            id: data.id,
            name: data.name,
            format: data.format,
            revision: 1,
            published: false,
            references: 1,
          },
        ],
        selected: data.id,
      },
    });
    return { ok: true, data };
  });
  sessionStorage.clear();
  localStorage.setItem(
    "mishop:admin:dynamic-code-editor:v1:99",
    JSON.stringify({ fontSize: 14, autoBuild: false }),
  );
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const click = async (text: string) =>
    act(async () => {
      const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
        (btn) => btn.textContent?.replace(/\s/g, "") === text.replace(/\s/g, "") && !btn.disabled,
      );
      expect(button).toBeDefined();
      button!.click();
    });
  try {
    await act(async () => root.render(<DynamicEditorRoute adminUserId={99} productId={99} />));
    expect(document.querySelector("[data-dynamic-editor-route]")).not.toBeNull();
    expect(
      document.querySelector("[data-dynamic-code-theme]")?.getAttribute("data-dynamic-code-theme"),
    ).toBe("light");
    const format = host.querySelector('[aria-label="源文件格式"]')!.closest(".ant-select")!;
    await act(async () => format.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
    const htmlOption = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
      (el) => el.textContent === "HTML",
    )!;
    expect(htmlOption).toBeDefined();
    await act(async () => htmlOption.click());
    const input = document.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "数据库草稿",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("保存");
    expect(storeDynamicPageDraft).toHaveBeenCalledWith(
      99,
      expect.objectContaining({ name: "数据库草稿" }),
    );
    expect(nav.documentReplace).toHaveBeenCalledWith("/admin/products/99");
    expect(readSessionDynamicLibrary(sessionStorage, 99).items).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
