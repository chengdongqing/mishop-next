// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vite-plus/test";
import type { PodProjection } from "@/modules/pod/simple-customization-preview";
import CustomizeForm from "./customize-form";

const mocks = vi.hoisted(() => ({
  user: null as { id: number } | null,
  add: vi.fn(),
  reloadCart: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/contexts/user-info-context", () => ({ useUserInfo: () => mocks.user }));
vi.mock("@/contexts/cart-context", () => ({ useCart: () => ({ reloadCart: mocks.reloadCart }) }));
vi.mock("@/services/cart", () => ({ addCustomizedToCart: mocks.add }));

const projection: PodProjection = {
  version: 1,
  campaignId: 11,
  podProductId: 12,
  designRevision: "test-revision",
  title: "定制测试",
  purchasable: true,
  limitations: ["定制示意非印刷文件"],
  fields: [
    {
      key: "name",
      kind: "text",
      label: "姓名",
      required: true,
      defaultValue: "",
      maxLength: 12,
      allowEmoji: false,
    },
    {
      key: "shape",
      kind: "choice",
      label: "图案",
      required: true,
      defaultValue: "a",
      options: [
        { value: "a", label: "圆形", imageUrl: "/files/pod-circle.png" },
        { value: "b", label: "方形", imageUrl: "/files/pod-square.png" },
      ],
    },
  ],
  designs: [
    {
      artworkId: 1,
      templateId: 2,
      name: "正面",
      width: 400,
      height: 400,
      layers: [
        {
          id: "1",
          kind: "color",
          left: 0,
          top: 0,
          width: 400,
          height: 400,
          angle: 0,
          originX: "left",
          originY: "top",
          opacity: 1,
          fill: "#fff",
        },
        {
          id: "2",
          kind: "text",
          left: 200,
          top: 200,
          width: 200,
          height: 60,
          angle: 0,
          originX: "center",
          originY: "center",
          opacity: 1,
          fieldKey: "name",
          text: "默认姓名",
          fontSize: 24,
          fontFamily: "Arial",
          align: "center",
        },
        {
          id: "3",
          kind: "image",
          left: 20,
          top: 20,
          width: 90,
          height: 90,
          angle: 0,
          originX: "left",
          originY: "top",
          opacity: 1,
          fieldKey: "shape",
          imageUrl: "/files/pod-circle.png",
        },
      ],
    },
  ],
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.clearAllMocks();
  mocks.user = null;
  mocks.add.mockReset();
  mocks.reloadCart.mockReset().mockResolvedValue(undefined);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render(options: { checkout?: boolean; stock?: number; purchasable?: boolean } = {}) {
  await act(async () =>
    root.render(
      <CustomizeForm
        projection={{ ...projection, purchasable: options.purchasable ?? true }}
        productId={1}
        skuId={2}
        stock={options.stock ?? 3}
        checkout={options.checkout ?? false}
      />,
    ),
  );
}
const field = (label: string) => {
  const l = [...host.querySelectorAll("label")].find((node) => node.textContent?.includes(label));
  return l?.control as HTMLInputElement | HTMLSelectElement;
};
async function type(value: string) {
  const input = field("姓名") as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function choose(value: string) {
  const optionLabel = projection.fields
    .find((item) => item.key === "shape")
    ?.options?.find((item) => item.value === value)?.label;
  await act(async () =>
    host
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
  );
  const option = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
    (item) => item.textContent === optionLabel,
  )!;
  expect(option).toBeDefined();
  await act(async () => option.click());
}

const preview = () => host.querySelector('svg[role="img"]')!;
const form = () => host.querySelector("form")!;
const submit = () => host.querySelector<HTMLButtonElement>('button[type="submit"]');
const submitEvent = () =>
  form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
it("预览显示原始默认文字，输入和清空即时更新，图片选择仅使用本地授权资源，字段可访问", async () => {
  await render();
  const input = field("姓名") as HTMLInputElement;
  expect(input.required).toBe(true);
  expect(input.maxLength).toBe(12);
  const hint = document.getElementById(input.getAttribute("aria-describedby")!);
  expect(hint?.textContent).toContain("不支持表情符号");
  expect(preview().getAttribute("aria-label")).toBe("正面 定制示意图");
  expect(preview().textContent).toContain("默认姓名");
  expect(input.checkValidity()).toBe(false);
  await type("小米");
  expect(input.checkValidity()).toBe(true);
  expect(preview().textContent).toContain("小米");
  await type("  ");
  expect(input.checkValidity()).toBe(false);
  await type("😀");
  expect(input.checkValidity()).toBe(false);
  await type("");
  expect(preview().textContent).toContain("默认姓名");
  await choose("b");
  expect(preview().querySelector("image")?.getAttribute("href")).toBe("/files/pod-square.png");
  expect(host.querySelector('[role="status"]')?.textContent).toContain("不产生购物车或订单数据");
  expect(submit()).toBeNull();
  await act(async () => submitEvent());
  expect(mocks.add).not.toHaveBeenCalled();
});
it("交易模式也不允许预览专用设计、缺货或未登录用户提交订单", async () => {
  await render({ checkout: true, purchasable: false });
  expect(host.textContent).toContain("仅支持预览");
  expect(submit()).toBeNull();
  expect(host.querySelector("a")).toBeNull();
  await render({ checkout: true, stock: 0 });
  expect(host.querySelector("button")?.disabled).toBe(true);
  expect(host.textContent).toContain("暂时缺货");
  await render({ checkout: true });
  const href = host.querySelector("a")?.getAttribute("href") ?? "";
  expect(new URL(href, "http://localhost").searchParams.get("callback")).toBe(
    "/products/1/buy?sku=2",
  );
  await act(async () => submitEvent());
  expect(mocks.add).not.toHaveBeenCalled();
});
it("单次提交仅发送选择，失败保留输入，成功才刷新商城购物车并导航", async () => {
  mocks.user = { id: 7 };
  await render({ checkout: true });
  await type("小米");
  await choose("b");
  expect(form().checkValidity()).toBe(true);
  mocks.add.mockResolvedValueOnce({ ok: false, error: "设计已更新" });
  await act(async () => submitEvent());
  expect(host.querySelector('[role="alert"]')?.textContent).toBe("设计已更新");
  expect(field("姓名")?.value).toBe("小米");
  expect(host.querySelector(".ant-select-selection-item")?.textContent).toBe("方形");
  expect(mocks.reloadCart).not.toHaveBeenCalled();
  expect(mocks.push).not.toHaveBeenCalled();
  let resolve!: (result: { ok: true }) => void;
  mocks.add.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  await act(async () => submitEvent());
  expect(submit()?.disabled).toBe(true);
  expect(submit()?.getAttribute("aria-busy")).toBe("true");
  expect(mocks.add).toHaveBeenLastCalledWith({
    productId: 1,
    skuId: 2,
    revision: "test-revision",
    selections: { name: "小米", shape: "b" },
    quantity: 1,
  });
  expect(mocks.push).not.toHaveBeenCalled();
  await act(async () => resolve({ ok: true }));
  expect(mocks.reloadCart).toHaveBeenCalledTimes(1);
  expect(mocks.push).toHaveBeenCalledWith("/cart");
});
