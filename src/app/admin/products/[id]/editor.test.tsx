// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import { updateCatalog } from "../../actions";
import Editor from "./editor";

vi.mock("../../actions", () => ({ updateCatalog: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ default: { success: vi.fn() } }));
vi.mock("next/image", () => ({ default: () => null }));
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
    Array.from(host.querySelectorAll("button")).find((el) => el.textContent?.includes(text));
  const field = (label: string) =>
    Array.from(host.querySelectorAll("label"))
      .find((l) => l.textContent?.trim() === label)!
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
    expect(action("保存商品资料")).toBeUndefined();
    expect(host.querySelector("fieldset")!.disabled).toBe(true);
    await act(async () => root.render(<Editor model={model} />));
    await act(async () => action("添加规格组合")!.click());
    expect(field("可售库存").value).toBe("");
    expect(action("上架")).toBeUndefined();
    await type("属性 1", "颜色");
    await type("颜色", "白色");
    await type("规格简称", "白色");
    await type("售价（元）", "19.9");
    await type("可售库存", "2");
    await act(async () => field("旗舰").click());
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "库存已变化" });
    await act(async () => action("保存商品资料")!.click());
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
              staticDetails: [{ name: "详情", children: ["/a.png", "/b.png", "/c.png"] }],
              variants: [variant],
            },
          }}
        />,
      ),
    );
    const sections = host.querySelectorAll("section");
    const detail = Array.from(sections).find((section) =>
      section.textContent?.includes("静态详情分组"),
    )!;
    const gallery = host.querySelector("details")!;
    function images(el: Element) {
      return Array.from(el.querySelectorAll<HTMLInputElement>('input[aria-label^="图片 "]')).map(
        (input) => input.value,
      );
    }
    async function dragFirstDown(el: Element) {
      const handles = Array.from(
        el.querySelectorAll<HTMLButtonElement>('button[aria-label^="拖动图片"]'),
      );
      const rows = handles.map((handle) =>
        handle.closest<HTMLElement>("[data-admin-sortable-id]")!,
      );
      expect(rows).toHaveLength(3);
      const firstId = rows[0].dataset.adminSortableId;
      rows.forEach((row, i) => {
        row.getBoundingClientRect = () => new DOMRect(0, i * 64, 300, 60);
      });
      const dispatch = async (target: EventTarget, type: string, y: number) => {
        await act(async () => {
          const event = new MouseEvent(type, {
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: 20,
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
      await dispatch(document, "pointermove", 90);
      await dispatch(document, "pointerup", 90);
      const reordered = Array.from(
        el.querySelectorAll<HTMLButtonElement>('button[aria-label^="拖动图片"]'),
      ).map((handle) => handle.closest<HTMLElement>("[data-admin-sortable-id]")!);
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
    await dragFirstDown(gallery);
    expect(images(gallery)).toEqual(["/gb.png", "/ga.png", "/gc.png"]);
    await act(async () =>
      Array.from(gallery.querySelectorAll("button"))
        .find((button) => button.textContent === "移除")!
        .click(),
    );
    expect(images(gallery)).toEqual(["/ga.png", "/gc.png"]);
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((button) => button.textContent === "保存商品资料")!
        .click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        staticDetails: [{ name: "详情", children: ["/a.png", "/c.png"] }],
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
    const color = Array.from(host.querySelectorAll("label"))
      .find((l) => l.textContent?.trim() === "颜色")!
      .querySelector("input")!;
    expect(color.readOnly).toBe(false);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        color,
        "深黑色",
      );
      color.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.mocked(updateCatalog).mockResolvedValue({ ok: false, error: "测试不写库" });
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent?.includes("保存商品资料"))!
        .click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        variants: [
          expect.objectContaining({
            id: 88,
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

it("上架商品可修改日常信息、价格库存，规格身份和新增组合保持保护", async () => {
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
      .find((l) => l.textContent?.trim() === label)!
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
    expect(headerNote.textContent).toContain("规格身份需先下架");
    expect(field("颜色").readOnly).toBe(true);
    expect(field("规格简称").readOnly).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input[name="slug"]')!.readOnly).toBe(true);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === "添加规格组合")).toBe(
      false,
    );
    expect(field("售价（元）").readOnly).toBe(false);
    expect(field("可售库存").readOnly).toBe(false);
    await type(host.querySelector<HTMLInputElement>('input[name="name"]')!, "手机新名称");
    await type(field("售价（元）"), "18.90");
    await type(field("可售库存"), "0");
    const unpublish = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === "下架",
    )!;
    expect(unpublish).toBeDefined();
    expect(unpublish.disabled).toBe(true);
    expect(unpublish.getAttribute("aria-description")).toContain("先保存");
    vi.mocked(updateCatalog).mockResolvedValue({
      ok: false,
      error: "商品资料或库存已变化，请刷新后重新核对",
    });
    await act(async () =>
      [...host.querySelectorAll("button")].find((b) => b.textContent === "保存商品资料")!.click(),
    );
    expect(updateCatalog).toHaveBeenLastCalledWith(
      1,
      "initial",
      expect.objectContaining({
        name: "手机新名称",
        slug: "sample",
        variants: [
          expect.objectContaining({
            id: 88,
            name: "黑色",
            attributes: [{ name: "颜色", value: "黑色" }],
            stocks: 0,
            price: "18.90",
          }),
        ],
      }),
      [],
    );
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("商品资料或库存已变化");
    expect(field("可售库存").value).toBe("0");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
