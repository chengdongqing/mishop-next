// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { importCatalogDraft, previewCatalogDraft } from "../../actions";
import ImportForm from "./form";
import { readMiProductLink } from "@/modules/products/mi-product-link";
import { parseStaticImport } from "@/modules/products/static-import";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/products/import",
}));
vi.mock("../../actions", () => ({
  importCatalogDraft: vi.fn(async () => ({ ok: true, data: 45 })),
  previewCatalogDraft: vi.fn(),
}));
vi.mock("../thumbnail", () => ({ default: () => null }));

it.each(["链接", "JSON"])("粘贴官网%s，自动映射后进入现有编辑器，审核修改后保存", async (mode) => {
  vi.clearAllMocks();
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
  const request = vi.fn(async () => Response.json(raw));
  vi.stubGlobal("fetch", request);
  vi.mocked(previewCatalogDraft).mockImplementation(async (data) => {
    if (typeof data !== "string") return parseStaticImport(data, true);
    const mapped = await readMiProductLink(data);
    return mapped.ok ? parseStaticImport(mapped.data, true) : mapped;
  });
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
    const link = "https://www.mi.com/shop/buy/detail?product_id=25526";
    vi.mocked(previewCatalogDraft).mockResolvedValueOnce({ ok: false, error: "请重新登录" });
    set(textarea, link);
    await submit();
    expect(previewCatalogDraft).toHaveBeenCalledWith(link);
    expect(textarea.value).toBe(link);
    expect(importCatalogDraft).not.toHaveBeenCalled();
    set(textarea, mode === "链接" ? "  " + link + "  " : JSON.stringify(raw));
    await submit();
    expect(request).toHaveBeenCalledTimes(mode === "链接" ? 1 : 0);
    if (mode === "链接") {
      expect(previewCatalogDraft).toHaveBeenLastCalledWith(link);
    } else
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
    expect(host.textContent).toContain("1 个组合");
    await act(async () => {
      host
        .querySelector(".ant-cascader")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    const option = [...document.querySelectorAll<HTMLElement>(".ant-cascader-menu-item")].find(
      (item) => item.textContent?.trim() === "测试分类",
    );
    expect(option).toBeDefined();
    await act(async () => option!.click());
    const stock = host.querySelector<HTMLInputElement>('input[type="number"][min="0"]')!;
    expect(stock.readOnly).toBe(false);
    expect(stock.value).toBe("0");
    set(stock, "7");
    set(name, "审核后的名称");
    await submit();
    expect(importCatalogDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "审核后的名称",
        categoryId: 3,
        source,
        variants: [
          expect.objectContaining({
            name: "黑色",
            price: "199.00",
            stocks: 7,
            initialStock: 7,
            costPrice: null,
          }),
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
