// @vitest-environment jsdom
import AdminModal from "@/components/admin/admin-modal";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import PublicationButton from "./publication-button";
import { publishProduct } from "./actions";

vi.mock("./actions", () => ({ publishProduct: vi.fn() }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));

it("后台 AntD 弹窗取消不提交，确认携带原状态，冲突时显示错误并恢复操作", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  document.body.innerHTML = '<div id="main"></div><div id="popup"></div>';
  const root = createRoot(document.querySelector("#main")!);
  const click = async (selector: string) => {
    await act(async () => {
      document.querySelector<HTMLButtonElement>(selector)!.click();
    });
  };
  const dialogButton = (name: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.replace(/\s/g, "") === name,
    )!;
  try {
    await act(async () => root.render(<PublicationButton id={7} name="样品" enabled />));
    await click("#main button");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("确定下架「样品」吗");
    await act(async () => dialogButton("取消").click());
    expect(publishProduct).not.toHaveBeenCalled();
    await click("#main button");
    vi.mocked(publishProduct).mockResolvedValue({ ok: false, error: "商品状态已变化" });
    await act(async () => dialogButton("下架").click());
    expect(publishProduct).toHaveBeenCalledExactlyOnceWith(7, true, undefined);
    expect(document.querySelector('#main [role="alert"]')?.textContent).toBe("商品状态已变化");
    expect(document.querySelector("#main button:disabled")).toBeNull();
    await act(async () =>
      root.render(
        <AdminModal
          open
          title="测试失败反馈"
          onOk={async () => {
            throw new Error("内部信息");
          }}
        >
          测试内容
        </AdminModal>,
      ),
    );
    await act(async () => dialogButton("确认").click());
    expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain(
      "操作失败",
    );
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain("内部信息");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  }
});
