// @vitest-environment jsdom
import popup from "@/components/ui/popup";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import PublicationButton from "./publication-button";
import { publishProduct } from "./actions";
vi.mock("./actions", () => ({ publishProduct: vi.fn() }));
it("后台取消不提交，确认携带原状态，冲突时显示错误并恢复操作", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  // jsdom 缺少原生 dialog 方法，保留真实的 React portal 和取消事件。
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  document.body.innerHTML = '<div id="main"></div><div id="popup"></div>';
  const root = createRoot(document.querySelector("#main")!);
  const click = async (selector: string) => {
    await act(async () => {
      document.querySelector<HTMLButtonElement>(selector)!.click();
    });
  };
  const finish = async () => {
    await act(async () => {
      vi.advanceTimersByTime(550);
    });
  };
  try {
    await act(async () => root.render(<PublicationButton id={7} name="样品" enabled />));
    await click("#main button");
    expect(document.querySelector("dialog")?.textContent).toContain("确定下架「样品」吗");
    await act(async () => {
      document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    await finish();
    expect(publishProduct).not.toHaveBeenCalled();
    expect(document.querySelector("dialog")).toBeNull();
    vi.mocked(publishProduct).mockResolvedValue({ ok: false, error: "商品状态已变化" });
    await click("#main button");
    const confirm = Array.from(document.querySelectorAll("dialog button")).find(
      (b) => b.textContent === "下架",
    ) as HTMLButtonElement;
    await act(async () => confirm.click());
    await finish();
    expect(publishProduct).toHaveBeenCalledExactlyOnceWith(7, true, undefined);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("商品状态已变化");
    expect(document.querySelector("#main button:disabled")).toBeNull();
    await act(async () => {
      popup.confirm("测试失败反馈", {
        onOk: async () => {
          throw new Error("内部信息");
        },
      });
    });
    const ok = Array.from(document.querySelectorAll("dialog button")).find(
      (b) => b.textContent === "确定",
    ) as HTMLButtonElement;
    await act(async () => ok.click());
    expect(document.querySelector('dialog [role="alert"]')?.textContent).toContain("操作未能确认");
    expect(document.querySelector("dialog")?.textContent).not.toContain("内部信息");
    await act(async () => {
      document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    await finish();
    expect(document.body.style.overflow).toBe("");
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  }
});
