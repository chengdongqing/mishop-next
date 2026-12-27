// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { importCatalogDraft, previewCatalogDraft } from "../../actions";
import ImportForm from "./form";
import { parseStaticImport } from "@/modules/products/static-import";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("../../actions", () => ({
  importCatalogDraft: vi.fn(async () => ({ ok: true, data: 45 })),
  previewCatalogDraft: vi.fn(),
}));
vi.mock("../thumbnail", () => ({ default: () => null }));

it("粘贴原始官网 JSON，自动映射后进入现有编辑器，审核修改后保存", async () => {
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
  const source = "mi:25526";
  const raw = {
    code: 200,
    data: {
      product_info: { product_id: 25526, name: "授权测试商品", product_desc: "测试简介" },
      buy_option: [{ name: "颜色", prop_cfg_id: 2, list: [{ prop_value_id: 3, name: "黑色" }] }],
      goods_list: [
        {
          goods_info: {
            product_id: 25526,
            prop_list: [{ prop_cfg_id: 2, prop_value_id: 3 }],
            price: "199.00",
            market_price: "199.00",
            img_url: "//cdn.cnbj1.fds.api.mi-img.com/test.jpg",
            imgs: ["https://cdn.cnbj1.fds.api.mi-img.com/test.jpg"],
          },
        },
      ],
      ignored: "不需要传送的原始响应字段",
    },
  };
  vi.mocked(previewCatalogDraft).mockImplementation(async (data) => parseStaticImport(data, true));
  try {
    await act(async () =>
      root.render(
        <ImportForm categories={[{ id: 3, name: "测试分类", parentId: 0 }]} labels={[]} />,
      ),
    );
    const set = (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const submit = () => act(async () => host.querySelector("form")!.requestSubmit());
    const textarea = host.querySelector("textarea")!;
    set(textarea, "invalid");
    await submit();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("不是有效 JSON");
    expect(previewCatalogDraft).not.toHaveBeenCalled();
    set(textarea, JSON.stringify(raw));
    await submit();
    expect(previewCatalogDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "授权测试商品",
        source,
        variants: [expect.objectContaining({ name: "黑色", price: "199.00" })],
      }),
    );
    expect(JSON.stringify(vi.mocked(previewCatalogDraft).mock.calls)).not.toContain("不需要传送");
    expect(importCatalogDraft).not.toHaveBeenCalled();
    const name = host.querySelector<HTMLInputElement>('input[name="name"]')!;
    expect(name.value).toBe("授权测试商品");
    expect(host.querySelector<HTMLInputElement>('input[name="pictureUrl"]')?.value).toBe(
      "https://cdn.cnbj1.fds.api.mi-img.com/test.jpg",
    );
    expect(host.textContent).toContain("销售规格 · 1 个组合");
    await act(async () => {
      host
        .querySelector(".ant-select-selector")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    const option = [...document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item")].find(
      (item) => item.textContent === "测试分类",
    );
    expect(option).toBeDefined();
    await act(async () => option!.click());
    set(name, "审核后的名称");
    await submit();
    expect(importCatalogDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "审核后的名称",
        categoryId: 3,
        source,
        variants: [
          expect.objectContaining({ name: "黑色", price: "199.00", stocks: 0, costPrice: null }),
        ],
      }),
    );
    expect(replace).toHaveBeenCalledWith("/admin/products/45");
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
