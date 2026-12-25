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

it("下架商品的详情和SKU画廊立即响应上下移除，保存提交真实顺序", async () => {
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
    await act(async () =>
      detail.querySelector<HTMLButtonElement>('button[aria-label="下移"]')!.click(),
    );
    expect(images(detail)).toEqual(["/b.png", "/a.png", "/c.png"]);
    await act(async () =>
      Array.from(detail.querySelectorAll("button"))
        .find((button) => button.textContent === "移除")!
        .click(),
    );
    expect(images(detail)).toEqual(["/a.png", "/c.png"]);
    await act(async () =>
      gallery.querySelector<HTMLButtonElement>('button[aria-label="下移"]')!.click(),
    );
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
