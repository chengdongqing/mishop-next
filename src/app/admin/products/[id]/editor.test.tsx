// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import { publishProduct, updateCatalog } from "../../actions";
import Editor from "./editor";
import EditorSession from "./editor-session";
import styles from "./editor.module.css";

vi.mock("./use-dynamic-page-library", () => ({
  useDynamicPageLibrary: () => ({
    library: {
      items: [
        {
          id: 314,
          name: "Ultra 动态概述",
          published: true,
          references: 0,
          format: "tsx",
        },
      ],
      selected: null,
    },
    mode: "database",
  }),
}));
vi.mock("./dynamic-page-actions", () => ({
  readDynamicCatalogPages: vi.fn(async () => ({
    ok: true,
    data: {
      items: [
        {
          id: 314,
          name: "Ultra 动态概述",
          published: true,
          references: 0,
          format: "tsx",
        },
      ],
      page: 1,
      total: 1,
      pageSize: 10,
    },
  })),
  readDynamicPageSummary: vi.fn(async () => ({ ok: false, error: "invalid" })),
}));
vi.mock("./item-report", () => ({ default: () => <p>单品统计测试</p> }));
vi.mock("../../actions", () => ({ updateCatalog: vi.fn(), publishProduct: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ default: { success: vi.fn() } }));
vi.mock("next/image", () => ({ default: () => null }));
async function switchPanel(host: HTMLElement, index: number) {
  const radio = host.querySelectorAll<HTMLInputElement>('[data-editor-switch] input[type="radio"]')[
    index
  ];
  await act(async () => radio.click());
  expect(radio.checked).toBe(true);
}
const model = {
  version: "initial",
  canEdit: true,
  canPublish: true,
  categories: [{ id: 1, name: "手机", parentId: 0 }],
  labels: [{ id: 2, categoryId: 1, name: "旗舰" }],
  snapshot: {
    id: 1,
    name: "手机样品",
    slug: null,
    pictureUrl: "/sample.png",
    categoryId: 1,
    enabled: false,
    description: null,
    staticDetails: null,
    detailMode: "static" as const,
    detailTemplate: null,
    variants: [],
    labelIds: [],
  },
};
it("只读无保存入口，编辑时必须主动录入库存，冲突保留输入且不允许直接发布", async () => {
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
  const action = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (el) => el.getAttribute("aria-label") === text || el.textContent?.includes(text),
    );
  const field = (label: string) =>
    Array.from(host.querySelectorAll("label"))
      .find((l) => l.textContent?.trim() === label || l.firstChild?.textContent?.trim() === label)!
      .querySelector("input")!;
  const type = async (label: string, text: string) => {
    const el = field(label);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  try {
    await act(async () =>
      root.render(<Editor model={{ ...model, canEdit: false, canPublish: false }} />),
    );
    expect(action("保存")).toBeUndefined();
    expect(host.querySelector("fieldset")!.disabled).toBe(true);
    await act(async () => root.render(<Editor model={model} />));
    expect(
      Array.from(host.querySelectorAll("[data-editor-switch] label"), (el) => el.textContent),
    ).toEqual(["商品详情", "商品规格", "统计分析"]);
    await switchPanel(host, 1);
    const variants = host.querySelector('[data-editor-panel="variants"]')!;
    expect(variants.hasAttribute("data-editor-flat")).toBe(true);
    expect(variants.querySelector("h2")?.textContent).toBe("0 个组合");
    expect(variants.textContent).not.toContain("下架后可修正规格属性");
    expect(action("保存")?.disabled).toBe(true);
    expect(action("撤销")?.disabled).toBe(true);
    expect(action("重做")?.disabled).toBe(true);
    await act(async () => action("添加规格")!.click());
    expect(variants.querySelector("h2")?.textContent).toBe("1 个组合");
    expect(variants.querySelectorAll(":scope > [data-variant-card]")).toHaveLength(1);
    expect(variants.querySelector("[data-variant-card]")?.getAttribute("role")).toBe("group");
    expect(field("成本价").placeholder).toBe("");
    expect(field("原价").required).toBe(false);
    expect(field("限购").required).toBe(false);
    expect(variants.textContent).not.toContain("（可选）");
    const removeRow = host.querySelector<HTMLButtonElement>('button[aria-label="移除本行"]')!;
    expect(removeRow.className).toContain("cursor-pointer");
    expect(removeRow.classList.contains(styles.variantAction)).toBe(true);
    expect(removeRow.querySelector("svg")).not.toBeNull();
    expect(removeRow.textContent).toBe("");
    await act(async () => removeRow.click());
    expect(host.querySelector('button[aria-label="移除本行"]')).toBeNull();
    const shortcut = async (init: KeyboardEventInit, target: EventTarget = document) => {
      const event = new KeyboardEvent("keydown", {
        key: "z",
        bubbles: true,
        cancelable: true,
        ...init,
      });
      await act(async () => target.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(await shortcut({ ctrlKey: true })).toBe(true);
    expect(host.querySelector('button[aria-label="移除本行"]')).not.toBeNull();
    expect(await shortcut({ ctrlKey: true, shiftKey: true })).toBe(true);
    expect(host.querySelector('button[aria-label="移除本行"]')).toBeNull();
    expect(await shortcut({ metaKey: true })).toBe(true);
    expect(host.querySelector('button[aria-label="移除本行"]')).not.toBeNull();
    expect(await shortcut({ metaKey: true, shiftKey: true })).toBe(true);
    expect(host.querySelector('button[aria-label="移除本行"]')).toBeNull();
    expect(action("重做")!.disabled).toBe(true);
    expect(await shortcut({ ctrlKey: true })).toBe(true);
    expect(await shortcut({ metaKey: true })).toBe(true);
    expect(action("撤销")!.disabled).toBe(true);
    expect(action("撤销")!.getAttribute("aria-disabled")).toBe("true");
    expect(action("撤销")!.classList.contains(styles.historyAction)).toBe(true);
    expect(await shortcut({ ctrlKey: true })).toBe(false);
    expect(host.querySelector('button[aria-label="移除本行"]')).toBeNull();
    expect(await shortcut({ ctrlKey: true, key: "y" })).toBe(true);
    expect(await shortcut({ metaKey: true, shiftKey: true })).toBe(true);
    expect(action("重做")!.disabled).toBe(true);
    expect(await shortcut({ metaKey: true, shiftKey: true })).toBe(false);
    await act(async () => action("添加规格")!.click());
    expect(action("重做")!.disabled).toBe(true);
    const addAttribute = action("添加属性")!;
    expect(addAttribute.className).toContain("cursor-pointer");
    expect(addAttribute.querySelector("svg")).not.toBeNull();
    expect(addAttribute.textContent).toBe("");
    expect(addAttribute.classList.contains(styles.variantAction)).toBe(true);
    expect(addAttribute.getAttribute("title")).toBeNull();
    await act(async () => addAttribute.click());
    const removeLast = action("移除末项")!;
    expect(removeLast.className).toContain("cursor-pointer");
    expect(removeLast.querySelector("svg")).not.toBeNull();
    expect(removeLast.textContent).toBe("");
    expect(removeLast.getAttribute("title")).toBeNull();
    expect(removeLast.className).not.toContain("ant-btn-dangerous");
    expect(removeLast.classList.contains(styles.attributeRemoveAction)).toBe(true);
    expect(removeLast.classList.contains(styles.variantAction)).toBe(true);
    expect(removeLast.classList.contains(styles.attributeAction)).toBe(true);
    await act(async () => removeLast.click());
    expect(action("移除末项")).toBeUndefined();
    await act(async () => action("撤销")!.click());
    expect(action("移除末项")).not.toBeUndefined();
    await act(async () => action("重做")!.click());
    expect(action("移除末项")).toBeUndefined();
    expect(field("可售库存").value).toBe("");
    expect(action("上架")).toBeUndefined();
    await type("属性 1", "颜色");
    await type("颜色", "白色");
    await type("规格简称", "白色");
    await type("售价（元）", "19.9");
    await type("可售库存", "2");
    const stock = field("可售库存");
    expect(await shortcut({ ctrlKey: true }, stock)).toBe(true);
    expect(stock.value).toBe("");
    expect(await shortcut({ metaKey: true, shiftKey: true }, stock)).toBe(true);
    expect(stock.value).toBe("2");
    expect(action("重做")!.disabled).toBe(true);
    await switchPanel(host, 2);
    expect(await shortcut({ metaKey: true })).toBe(false);
    expect(host.textContent).toContain("单品统计测试");
    await switchPanel(host, 0);
    expect(host.querySelector<HTMLElement>('[data-editor-panel="variants"]')?.style.display).toBe(
      "none",
    );
    await switchPanel(host, 1);
    expect(field("可售库存")).toBe(stock);
    expect(stock.value).toBe("2");
    await act(async () => field("旗舰").click());
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "库存已变化" });
    await act(async () => action("保存")!.click());
    expect(updateCatalog).toHaveBeenCalledWith(
      1,
      "initial",
      expect.objectContaining({
        variants: [
          expect.objectContaining({
            price: "19.90",
            stocks: 2,
            attributes: [{ name: "颜色", value: "白色" }],
          }),
        ],
      }),
      [2],
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("库存已变化");
    expect(field("可售库存").value).toBe("2");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("下架商品的详情和SKU画廊实际拖放保持条目身份，保存提交真实顺序", async () => {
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
  const variant = {
    id: 1,
    name: "黑色",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 2,
    limits: null,
    attributes: [{ name: "颜色", value: "黑色" }],
    attributeRevision: 1,
    pictureUrl: "/sample.png",
    gallery: ["/ga.png", "/gb.png", "/gc.png"],
  };
  try {
    await act(async () =>
      root.render(
        <Editor
          model={{
            ...model,
            snapshot: {
              ...model.snapshot,
              staticDetails: [
                { name: "详情", children: ["/a.png", "/b.png", "/c.png"] },
                { name: "参数", children: ["/param.png"] },
                { name: "使用", children: ["/use.png"] },
              ],
              variants: [variant],
            },
          }}
        />,
      ),
    );
    const sections = host.querySelectorAll("section");
    const presentation = Array.from(sections).find((section) =>
      section.textContent?.includes("静态详情分组"),
    )!;

    expect(presentation.hasAttribute("data-editor-flat")).toBe(false);
    const detail = presentation.querySelector("[data-detail-group-content]")!;
    const groupCard = detail.closest("[data-admin-sortable-id]")!;
    expect(groupCard.className).toBe("mb-3 rounded-md bg-[var(--admin-subtle)] px-3 py-2");
    expect(
      Array.from(detail.querySelectorAll("[data-admin-sortable-id]")).every((row) =>
        row.classList.contains("bg-[var(--admin-surface)]"),
      ),
    ).toBe(true);
    function images(el: Element) {
      return Array.from(el.querySelectorAll<HTMLInputElement>('input[aria-label^="图片 "]')).map(
        (input) => input.value,
      );
    }
    async function dragFirstDown(el: Element, group = false) {
      const selector = group ? 'button[aria-label^="拖动分组"]' : 'button[aria-label^="拖动图片"]';
      const handles = Array.from(el.querySelectorAll<HTMLButtonElement>(selector));
      const rows = handles.map((handle) =>
        handle.closest<HTMLElement>("[data-admin-sortable-id]")!,
      );
      expect(rows).toHaveLength(3);
      const firstId = rows[0].dataset.adminSortableId;
      rows.forEach((row, i) => {
        row.getBoundingClientRect = () => new DOMRect(0, i * 64, 300, 60);
      });
      const dispatch = async (target: EventTarget, type: string, y: number, x = 20) => {
        await act(async () => {
          const event = new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: x,
            clientY: y,
          });
          Object.defineProperties(event, {
            isPrimary: { value: true },
            pointerId: { value: 1 },
            pointerType: { value: "mouse" },
          });
          target.dispatchEvent(event);
        });
      };
      await dispatch(handles[0], "pointerdown", 20);
      await dispatch(document, "pointermove", 32);
      // Move well past the row's right edge while dragging down.
      await dispatch(document, "pointermove", 90, 480);
      expect(rows[0].style.transform).toMatch(/translate3d\(0px, 70px,/);
      expect(rows[0].style.opacity).toBe("1");
      // The pointer ends in the gap after row 2, closer to row 2 than row 3.
      await dispatch(document, "pointermove", 125, 480);
      await dispatch(document, "pointerup", 125, 480);
      const reordered = Array.from(el.querySelectorAll<HTMLButtonElement>(selector)).map((handle) =>
        handle.closest<HTMLElement>("[data-admin-sortable-id]")!,
      );
      expect(reordered[1]).toBe(rows[0]);
      expect(reordered[1].dataset.adminSortableId).toBe(firstId);
      // dnd-kit suppresses the synthetic click generated immediately after a
      // pointer drop; the next deliberate user click comes after that window.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 75));
      });
    }
    await dragFirstDown(detail);
    expect(images(detail)).toEqual(["/b.png", "/a.png", "/c.png"]);
    await act(async () =>
      Array.from(detail.querySelectorAll("button"))
        .find((button) => button.textContent === "移除")!
        .click(),
    );
    expect(images(detail)).toEqual(["/a.png", "/c.png"]);
    await dragFirstDown(presentation, true);
    await switchPanel(host, 1);
    const gallery = host.querySelector("details")!;
    await dragFirstDown(gallery);
    expect(images(gallery)).toEqual(["/gb.png", "/ga.png", "/gc.png"]);
    const removeGalleryImage = gallery.querySelector<HTMLButtonElement>(
      'button[aria-label="移除"]',
    )!;
    expect(removeGalleryImage.className).toContain("cursor-pointer");
    expect(removeGalleryImage.querySelector("svg")).not.toBeNull();
    expect(removeGalleryImage.textContent).toBe("");
    await act(async () => removeGalleryImage.click());
    expect(images(gallery)).toEqual(["/ga.png", "/gc.png"]);
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((button) => button.textContent === "保存")!
        .click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        staticDetails: [
          { name: "参数", children: ["/param.png"] },
          { name: "详情", children: ["/a.png", "/c.png"] },
          { name: "使用", children: ["/use.png"] },
        ],
        variants: [expect.objectContaining({ id: 1, gallery: ["/ga.png", "/gc.png"] })],
      }),
      [],
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));

vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("商品标签保留原始选中和多值表单，权限只读时不提交标签", async () => {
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
  const withTags = {
    ...model,
    labels: [...model.labels, { id: 3, categoryId: 1, name: "预售" }],
    snapshot: { ...model.snapshot, labelIds: [2] },
  };
  try {
    await act(async () => root.render(<Editor model={withTags} />));
    const form = host.querySelector("form")!;
    const inputs = form.querySelectorAll<HTMLInputElement>('input[name="label"]');
    expect(inputs[0].checked).toBe(true);
    expect(inputs[1].checked).toBe(false);
    expect(new FormData(form).getAll("label")).toEqual(["2"]);
    await act(async () => inputs[1].click());
    expect(new FormData(form).getAll("label")).toEqual(["2", "3"]);
    expect(
      Array.from(host.querySelectorAll("button")).find((button) =>
        button.textContent?.includes("上架"),
      ),
    ).toBeUndefined();
    await act(async () =>
      root.render(<Editor model={{ ...withTags, canEdit: false, canPublish: false }} />),
    );
    expect(inputs[0].disabled).toBe(true);
    expect(new FormData(form).getAll("label")).toEqual([]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("已有 SKU 颜色可更正，原始 SKU ID 及库存、价格随表单维持", async () => {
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
  const variant = {
    id: 88,
    name: "黑色",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 3,
    limits: null,
    attributes: [{ name: "颜色", value: "黑色" }],
    attributeRevision: 1,
    pictureUrl: "/sample.png",
    gallery: [],
  };
  try {
    await act(async () =>
      root.render(
        <Editor model={{ ...model, snapshot: { ...model.snapshot, variants: [variant] } }} />,
      ),
    );
    await switchPanel(host, 1);
    const color = Array.from(host.querySelectorAll("label"))
      .find((l) => l.firstChild?.textContent?.trim() === "颜色")!
      .querySelector("input")!;
    expect(color.readOnly).toBe(false);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        color,
        "深黑色",
      );
      color.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const shorthand = Array.from(host.querySelectorAll("label"))
      .find((l) => l.firstChild?.textContent?.trim() === "规格简称")!
      .querySelector("input")!;
    expect(shorthand.value).toBe("深黑色");
    const undo = host.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
    await act(async () => undo.click());
    expect(shorthand.value).toBe("黑色");
    const redo = host.querySelector<HTMLButtonElement>('button[aria-label="重做"]')!;
    await act(async () => redo.click());
    expect(shorthand.value).toBe("深黑色");
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent?.includes("保存"))!
        .click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        variants: [
          expect.objectContaining({
            id: 88,
            name: "深黑色",
            attributes: [{ name: "颜色", value: "深黑色" }],
            price: "19.90",
            stocks: 3,
          }),
        ],
      }),
      [],
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("上架商品允许直接保存分类、标识、已有和新增规格，仍保护已有 SKU 删除", async () => {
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
  const sku = {
    id: 88,
    name: "黑色",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 3,
    limits: null,
    attributes: [{ name: "颜色", value: "黑色" }],
    attributeRevision: 1,
    pictureUrl: "/sample.png",
    gallery: [],
  };
  const field = (label: string) =>
    Array.from(host.querySelectorAll("label"))
      .find((l) => l.textContent?.trim() === label || l.firstChild?.textContent?.trim() === label)!
      .querySelector("input")!;
  const type = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  try {
    await act(async () =>
      root.render(
        <Editor
          model={{
            ...model,
            snapshot: { ...model.snapshot, enabled: true, slug: "sample", variants: [sku] },
          }}
        />,
      ),
    );
    expect(host.querySelector("fieldset")!.disabled).toBe(false);
    const headerActions = host.querySelector("[data-product-header-actions]")!;
    const headerNote = host.querySelector("[data-product-header-note]")!;
    expect(headerActions.closest("header")).toBe(headerNote.closest("header"));
    expect(headerActions.parentElement).toBe(headerNote.previousElementSibling);
    expect(headerActions.contains(headerNote)).toBe(false);
    const preview = headerActions.querySelector('a[aria-label="预览"]')!;
    expect(preview.getAttribute("href")).toBe("/products/sample/buy");
    expect(preview.getAttribute("target")).toBe("_blank");
    expect(preview.textContent?.replace(/\s/g, "")).toBe("预览");
    expect(headerNote.textContent).toContain("保存修改后保持上架状态");
    await switchPanel(host, 1);
    expect(field("颜色").readOnly).toBe(false);
    expect(field("规格简称").readOnly).toBe(false);
    expect(host.querySelector<HTMLInputElement>('input[name="slug"]')!.readOnly).toBe(false);
    const marked = (label: string) =>
      !!field(label).closest("label")?.querySelector("[data-required-mark]");
    expect(["颜色", "规格简称", "售价（元）", "可售库存"].map(marked)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(["原价", "成本价", "限购"].map(marked)).toEqual([false, false, false]);
    expect(
      host
        .querySelector('input[name="name"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).not.toBeNull();
    expect(
      host
        .querySelector('input[name="pictureUrl"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).not.toBeNull();
    expect(
      host
        .querySelector('input[name="slug"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).toBeNull();
    expect(host.textContent).not.toContain("（选填）");
    expect(
      [...host.querySelectorAll("button")].some((b) => b.getAttribute("aria-label") === "添加规格"),
    ).toBe(true);
    expect(
      host.querySelector<HTMLButtonElement>('[data-variant-card] button[aria-label="移除本行"]')
        ?.disabled,
    ).toBe(true);
    expect(host.querySelector('button[aria-label="添加属性"]')).not.toBeNull();
    expect(field("售价（元）").readOnly).toBe(false);
    expect(field("可售库存").readOnly).toBe(false);
    // Language switching and authored translations still work while published.
    const pagePicker = host.querySelector<HTMLElement>("[data-localized-page-language]")!;
    expect(host.querySelectorAll("[data-localized-text-input] .ant-select")).toHaveLength(1);
    expect(
      pagePicker.closest("[data-localized-text-input]")?.querySelector('input[name="name"]'),
    ).not.toBeNull();
    const switchLanguage = async (language: string) => {
      await act(async () =>
        pagePicker
          .querySelector(".ant-select")!
          .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
      );
      const combobox = pagePicker.querySelector('[role="combobox"]')!;
      const popup = document
        .getElementById(combobox.getAttribute("aria-controls")!)
        ?.closest(".ant-select-dropdown");
      const choice = [
        ...(popup?.querySelectorAll<HTMLElement>(".ant-select-item-option") ?? []),
      ].find((el) => el.textContent?.includes(language))!;
      await act(async () => choice.click());
    };
    await switchLanguage("English");
    expect(marked("颜色")).toBe(false);
    expect(marked("规格简称")).toBe(false);
    expect(marked("售价（元）")).toBe(true);
    expect(field("颜色").readOnly).toBe(false);
    expect(field("规格简称").readOnly).toBe(false);
    expect(field("颜色").value).toBe("");
    expect(field("规格简称").value).toBe("");
    expect(field("规格简称").getAttribute("aria-label")).toContain("English");
    expect(field("售价（元）").value).toBe("19.90");
    await type(field("颜色"), "Black");
    await type(field("规格简称"), "Black Edition");
    await type(
      host.querySelector<HTMLInputElement>('input[aria-label="商品名称 · English"]')!,
      "English product",
    );
    await switchLanguage("简体中文");
    expect(field("颜色").readOnly).toBe(false);
    expect(field("规格简称").value).toBe("黑色");
    await type(field("颜色"), "深黑色");
    expect(field("规格简称").value).toBe("深黑色");
    await type(field("规格简称"), "深黑特别版");
    await type(host.querySelector<HTMLInputElement>('input[name="slug"]')!, "sample-updated");
    await type(host.querySelector<HTMLInputElement>('input[name="name"]')!, "手机新名称");
    await type(field("售价（元）"), "18.90");
    await type(field("可售库存"), "0");
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.getAttribute("aria-label") === "添加规格")!
        .click(),
    );
    const newRow = host.querySelectorAll<HTMLElement>("[data-variant-card]")[1];
    expect(newRow.querySelector('button[aria-label="移除本行"]')).not.toBeNull();
    expect(
      host.querySelector<HTMLButtonElement>('[data-variant-card] button[aria-label="移除本行"]')
        ?.disabled,
    ).toBe(false);
    const within = (label: string) =>
      [...newRow.querySelectorAll("label")]
        .find((l) => l.firstChild?.textContent?.trim() === label)!
        .querySelector("input")!;
    await type(within("颜色"), "白色");
    expect(within("规格简称").value).toBe("白色");
    await type(within("售价（元）"), "20.00");
    await type(within("可售库存"), "1");
    const unpublish = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "下架",
    )!;
    expect(unpublish).toBeDefined();
    expect(unpublish.disabled).toBe(false);
    expect(unpublish.getAttribute("aria-description")).toBeNull();
    vi.mocked(updateCatalog).mockResolvedValue({
      ok: false,
      error: "商品资料或库存已变化，请刷新后重新核对",
    });
    await act(async () =>
      [...host.querySelectorAll("button")].find((b) => b.textContent === "保存")!.click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        name: "手机新名称",
        translations: { en: { name: "English product" } },
        attributeTranslations: { en: { 颜色: { values: { 深黑色: "Black" } } } },
        slug: "sample-updated",
        variants: [
          expect.objectContaining({
            id: 88,
            translations: { en: { name: "Black Edition" } },
            name: "深黑特别版",
            attributes: [{ name: "颜色", value: "深黑色" }],
            stocks: 0,
            price: "18.90",
          }),
          expect.objectContaining({
            name: "白色",
            attributes: [{ name: "颜色", value: "白色" }],
            stocks: 1,
            price: "20.00",
          }),
        ],
      }),
      [],
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("商品资料或库存已变化");
    expect(field("可售库存").value).toBe("0");
    vi.mocked(updateCatalog).mockResolvedValue({ ok: true, data: "new-version" });
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.textContent === "保存")!
        .click(),
    );
    expect(unpublish.disabled).toBe(false);
    expect(headerNote.textContent).toContain("已上架");
    expect(host.querySelector('a[aria-label="预览"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("动态模式隐藏并禁用静态草稿，切回恢复，保存动态模板不覆盖原静态详情", async () => {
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
  try {
    await act(async () =>
      root.render(
        <Editor
          model={{
            ...model,
            snapshot: {
              ...model.snapshot,
              staticDetails: [{ name: "图集", children: ["/pic.png"] }],
            },
          }}
        />,
      ),
    );
    const area = host.querySelector<HTMLElement>('[data-editor-panel="presentation"]')!;
    const groups = area.querySelector("fieldset")!;
    const name = groups.querySelector<HTMLInputElement>("input[required]")!;
    const draft = groups.querySelector<HTMLInputElement>('input[aria-label="新图片地址"]')!;
    const type = async (el: HTMLInputElement, value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const modes = () =>
      area.querySelectorAll<HTMLInputElement>('[data-shop-segmented] input[type="radio"]');
    const chooseMode = async (index: number) => {
      await act(async () => modes()[index].click());
      expect(modes()[index].checked).toBe(true);
    };
    const choosePage = async () => {
      const combo = area.querySelector<HTMLElement>('[role="combobox"][aria-label="动态模板"]')!;
      await act(async () => {
        combo.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
        await new Promise((resolve) => setTimeout(resolve, 200));
      });
      const option = [
        ...document.querySelectorAll<HTMLElement>(".ant-select-item-option-content"),
      ].find((el) => el.textContent?.includes("Ultra"));
      expect(option).toBeDefined();
      await act(async () => option!.click());
    };
    const rows = () => Array.from(area.querySelectorAll<HTMLElement>("[data-dynamic-tab-row]"));
    await type(name, "");
    await type(draft, "/pending.png");
    expect(modes()).toHaveLength(2);
    expect(area.querySelector("[data-shop-segmented]")?.getAttribute("aria-label")).toBe(
      "展示方式",
    );
    expect(area.textContent).not.toContain("详情展示");
    expect(area.textContent).not.toContain("展示方式");
    await chooseMode(1);
    expect(area.textContent).not.toContain("请选择已注册的动态模板");
    expect(rows().map((row) => row.dataset.dynamicTabSlot)).toEqual(["overview", "specs"]);
    expect(rows()[0].closest("section")?.hasAttribute("data-editor-flat")).toBe(true);
    expect(
      rows().map((row) => row.querySelector<HTMLInputElement>("input[required]")!.value),
    ).toEqual(["概述", "参数"]);
    expect(
      rows().every(
        (row) =>
          row.closest("[data-admin-sortable-id]")?.className ===
          "mb-3 rounded-md bg-[var(--admin-subtle)] px-3 py-2",
      ),
    ).toBe(true);
    expect(groups.hidden).toBe(true);
    expect(name.willValidate).toBe(false);
    await choosePage();
    vi.mocked(updateCatalog).mockClear();
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(updateCatalog).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("请填写动态模板");
    await chooseMode(0);
    expect(groups.hidden).toBe(false);
    expect(name.willValidate).toBe(true);
    expect(draft.value).toBe("/pending.png");
    expect(draft.isConnected).toBe(true);
    await chooseMode(1);
    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain("Ultra");
    // The unused specs row may be removed without reintroducing it on the next toggle.
    await act(async () =>
      rows()[1].querySelector<HTMLButtonElement>('button[aria-label="移除分组"]')!.click(),
    );
    expect(rows()).toHaveLength(1);
    await chooseMode(0);
    await chooseMode(1);
    expect(rows().map((row) => row.dataset.dynamicTabSlot)).toEqual(["overview"]);
    vi.mocked(updateCatalog).mockClear().mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(updateCatalog).toHaveBeenCalledTimes(1);
    const payload = vi.mocked(updateCatalog).mock.calls[0][2];
    expect(payload).toMatchObject({
      detailMode: "dynamic",
      detailTemplate: "dynamic:314",
    });
    expect(payload).not.toHaveProperty("staticDetails");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("颜色共享图片独立编辑，SKU 图片覆盖可撤销，价格库存与历史原图不变", async () => {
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
  const black = {
    id: 88,
    name: "黑色 128GB",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 3,
    limits: null,
    attributes: [
      { name: "颜色", value: "黑色" },
      { name: "容量", value: "128GB" },
    ],
    attributeRevision: 1,
    pictureUrl: "/legacy-black.png",
    gallery: ["/legacy.png"],
  };
  const group = {
    axis: "颜色",
    groups: [
      { value: "黑色", pictureUrl: "/black.png", gallery: ["/b.png"] },
      { value: "白色", pictureUrl: "/white.png", gallery: ["/w.png"] },
    ],
  };
  try {
    await act(async () =>
      root.render(
        <Editor
          model={{
            ...model,
            snapshot: {
              ...model.snapshot,
              variantMedia: group,
              variants: [
                black,
                {
                  ...black,
                  id: 89,
                  name: "黑色 256GB",
                  price: "29.90",
                  stocks: 9,
                  attributes: [
                    { name: "颜色", value: "黑色" },
                    { name: "容量", value: "256GB" },
                  ],
                },
                {
                  ...black,
                  id: 90,
                  name: "白色 128GB",
                  attributes: [
                    { name: "颜色", value: "白色" },
                    { name: "容量", value: "128GB" },
                  ],
                },
              ],
            },
          }}
        />,
      ),
    );
    await switchPanel(host, 1);
    const groupCards = host.querySelectorAll("[data-variant-media-group]");
    const cards = host.querySelectorAll("[data-variant-card]");
    expect(groupCards).toHaveLength(2);
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector("details")).toBeNull();
    expect(cards[1].querySelector("details")).toBeNull();
    const override = cards[1].querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    await act(async () => override.click());
    expect(cards[1].querySelector("details")).not.toBeNull();
    expect(cards[0].querySelector("details")).toBeNull();
    const choices = [...host.querySelectorAll<HTMLButtonElement>("[data-variant-media-choice]")];
    expect(choices).toHaveLength(2);
    expect([...groupCards].every((card) => (card as HTMLElement).hidden)).toBe(true);
    await act(async () => choices[0].click());
    expect(choices[0].getAttribute("aria-expanded")).toBe("true");
    expect((groupCards[0] as HTMLElement).hidden).toBe(false);
    const groupPhoto = groupCards[0].querySelector<HTMLInputElement>('input:not([type="file"])')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        groupPhoto,
        "/black-new.png",
      );
      groupPhoto.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(groupPhoto.value).toBe("/black-new.png");
    await act(async () => choices[1].click());
    expect((groupCards[0] as HTMLElement).hidden).toBe(true);
    expect((groupCards[1] as HTMLElement).hidden).toBe(false);
    await act(async () => choices[1].click());
    expect([...groupCards].every((card) => (card as HTMLElement).hidden)).toBe(true);
    await act(async () => choices[0].click());
    expect(groupCards[0].querySelector('input:not([type="file"])')).toBe(groupPhoto);
    expect(groupPhoto.value).toBe("/black-new.png");
    const undo = host.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
    await act(async () => undo.click());
    expect(groupPhoto.value).toBe("/black.png");
    await act(async () => undo.click());
    expect(cards[1].querySelector("details")).toBeNull();
    expect(cards[0].textContent).toContain("使用黑色共享图片");
    await act(async () => override.click());
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        groupPhoto,
        "/black-new.png",
      );
      groupPhoto.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent?.includes("保存"))!
        .click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        variantMedia: {
          axis: "颜色",
          groups: [
            { value: "黑色", pictureUrl: "/black-new.png", gallery: ["/b.png"] },
            { value: "白色", pictureUrl: "/white.png", gallery: ["/w.png"] },
          ],
        },
        variants: [
          expect.objectContaining({
            id: 88,
            price: "19.90",
            stocks: 3,
            mediaOverride: false,
            pictureUrl: "/legacy-black.png",
          }),
          expect.objectContaining({
            id: 89,
            price: "29.90",
            stocks: 9,
            mediaOverride: true,
            pictureUrl: "/legacy-black.png",
          }),
          expect.objectContaining({ id: 90, mediaOverride: false }),
        ],
      }),
      [],
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("五色十七组 SKU 默认只展示紧凑颜色卡，最多展开一个共享图库", async () => {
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
  const colors = ["黑色", "白色", "星河蓝", "冰桃粉", "透明版"];
  const editions = ["12GB+512GB", "12GB+256GB", "16GB+512GB", "16GB+1TB"];
  const variants = [
    ...editions.flatMap((edition) => colors.slice(0, 4).map((color) => ({ edition, color }))),
    { edition: "16GB+1TB 特别版", color: "透明版" },
  ].map(({ edition, color }, i) => ({
    id: i + 53,
    name: edition + " " + color,
    price: "399",
    originalPrice: null,
    costPrice: null,
    stocks: 4,
    limits: null,
    attributes: [
      { name: "版本", value: edition },
      { name: "颜色", value: color },
    ],
    attributeRevision: 1,
    pictureUrl: "/old.png",
    gallery: [],
  }));
  const groups = colors.map((value, i) => ({
    value,
    pictureUrl: "/color-" + i + ".png",
    gallery: ["/extra-" + i + ".png"],
  }));
  try {
    await act(async () =>
      root.render(
        <Editor
          model={{
            ...model,
            snapshot: { ...model.snapshot, variants, variantMedia: { axis: "颜色", groups } },
          }}
        />,
      ),
    );
    await switchPanel(host, 1);
    const choices = [...host.querySelectorAll<HTMLButtonElement>("[data-variant-media-choice]")];
    const panels = [...host.querySelectorAll<HTMLElement>("[data-variant-media-group]")];
    expect(choices).toHaveLength(5);
    expect(host.querySelectorAll("[data-variant-card]")).toHaveLength(17);
    expect(panels.every((p) => p.hidden && !p.querySelector("input"))).toBe(true);
    for (const index of [0, 3, 4]) {
      await act(async () => choices[index].click());
      expect(panels.filter((p) => !p.hidden)).toEqual([panels[index]]);
      expect(choices[index].getAttribute("aria-expanded")).toBe("true");
    }
    await act(async () => choices[4].click());
    expect(panels.every((p) => p.hidden)).toBe(true);
    expect(panels[0].querySelector("input")).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("未保存修改时可以独立下架，服务端刷新后保留草稿和撤销，后续保存用自己的新版本且不自动上架", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const popup = document.body.appendChild(document.createElement("div"));
  popup.id = "popup";
  const root = createRoot(host);
  const sku = {
    id: 88,
    name: "黑色",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 3,
    limits: null,
    attributes: [{ name: "颜色", value: "黑色" }],
    attributeRevision: 1,
    pictureUrl: "/sample.png",
    gallery: [],
  };
  const publishedModel = {
    ...model,
    snapshot: { ...model.snapshot, enabled: true, slug: "sample", variants: [sku] },
  };
  const unpublishedModel = {
    ...publishedModel,
    version: "after-unpublish",
    snapshot: { ...publishedModel.snapshot, enabled: false },
  };
  const type = async (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const field = (label: string) =>
    [...host.querySelectorAll("label")]
      .find((l) => l.firstChild?.textContent?.trim() === label)!
      .querySelector("input")!;
  try {
    vi.mocked(publishProduct).mockClear();
    vi.mocked(updateCatalog).mockClear();
    await act(async () => root.render(<EditorSession model={publishedModel} />));
    await switchPanel(host, 1);
    const price = field("售价（元）");
    await type(price, "17.90");
    await type(field("颜色"), "深黑色");
    const unpublish = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "下架",
    )!;
    expect(unpublish.disabled).toBe(false);
    await act(async () => unpublish.click());
    const dialog = popup.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("未保存修改将继续保留");
    vi.mocked(publishProduct).mockResolvedValue({
      ok: true,
      data: { version: "after-unpublish", enabled: false },
    });
    await act(async () =>
      [...dialog.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.textContent?.replace(/\s/g, "") === "下架")!
        .click(),
    );
    expect(publishProduct).toHaveBeenCalledWith(1, true, "initial");
    expect(updateCatalog).not.toHaveBeenCalled();
    // Simulate the App Router delivering the new server snapshot/version.
    await act(async () => root.render(<EditorSession model={unpublishedModel} />));
    expect(field("售价（元）")).toBe(price);
    expect(price.value).toBe("17.90");
    expect(field("颜色").value).toBe("深黑色");
    expect(field("规格简称").value).toBe("深黑色");
    expect(host.querySelector("[data-product-header-note]")?.textContent).toContain("已下架");
    expect(
      host
        .querySelector('input[name="pictureUrl"]')
        ?.closest("label")
        ?.querySelector("[data-required-mark]"),
    ).toBeNull();
    expect(host.querySelector('a[aria-label="预览"]')).toBeNull();
    const undo = host.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
    await act(async () => undo.click());
    expect(field("颜色").value).toBe("黑色");
    const redo = host.querySelector<HTMLButtonElement>('button[aria-label="重做"]')!;
    await act(async () => redo.click());
    expect(field("颜色").value).toBe("深黑色");
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写数据库" });
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.textContent === "保存")!
        .click(),
    );
    expect(updateCatalog).toHaveBeenCalledWith(
      1,
      "after-unpublish",
      expect.objectContaining({
        variants: [expect.objectContaining({ id: 88, name: "深黑色", price: "17.90" })],
      }),
      [],
    );
    expect(publishProduct).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    popup.remove();
    vi.unstubAllGlobals();
  }
});

it("已保存 SKU 可在草稿中移除并撤销重做，保存提交剩余ID而不直接触发删除请求", async () => {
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
  const sku = {
    id: 88,
    name: "黑色",
    price: "19.90",
    originalPrice: null,
    costPrice: null,
    stocks: 3,
    limits: null,
    attributes: [{ name: "颜色", value: "黑色" }],
    attributeRevision: 1,
    pictureUrl: "/sample.png",
    gallery: [],
  };
  const second = { ...sku, id: 89, name: "白色", attributes: [{ name: "颜色", value: "白色" }] };
  try {
    vi.mocked(updateCatalog).mockClear();
    await act(async () =>
      root.render(
        <Editor model={{ ...model, snapshot: { ...model.snapshot, variants: [sku, second] } }} />,
      ),
    );
    await switchPanel(host, 1);
    const cards = () => [...host.querySelectorAll<HTMLElement>("[data-variant-card]")];
    const remove = cards()[0].querySelector<HTMLButtonElement>('button[aria-label="移除本行"]')!;
    expect(remove.disabled).toBe(false);
    await act(async () => remove.click());
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain("SKU 89");
    expect(updateCatalog).not.toHaveBeenCalled();
    const undo = host.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
    const redo = host.querySelector<HTMLButtonElement>('button[aria-label="重做"]')!;
    await act(async () => undo.click());
    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).toContain("SKU 88");
    await act(async () => redo.click());
    expect(cards()).toHaveLength(1);
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "模拟保存，不写业务库" });
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")]
        .find((b) => b.textContent === "保存")!
        .click(),
    );
    expect(updateCatalog).toHaveBeenCalledWith(
      1,
      "initial",
      expect.objectContaining({ variants: [expect.objectContaining({ id: 89 })] }),
      [],
    );
    expect(cards()).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
