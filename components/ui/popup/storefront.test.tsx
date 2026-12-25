// @vitest-environment jsdom
import { act } from "react";
import { expect, it, vi } from "vite-plus/test";
import popup from ".";

it("modern storefront confirm preserves RTL, approval/cancel order, pending guards and focus without altering actions", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  document.documentElement.lang = "ar";
  document.documentElement.dir = "rtl";
  const store = document.body.appendChild(document.createElement("div"));
  store.className = "storefront";
  const trigger = store.appendChild(document.createElement("button"));
  trigger.textContent = "فتح";
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "popup";
  const proto = HTMLDialogElement.prototype;
  const originalShow = proto.showModal,
    originalClose = proto.close;
  proto.showModal = function () {
    this.setAttribute("open", "");
  };
  proto.close = function () {
    this.removeAttribute("open");
  };
  const rejected = vi.fn(),
    completed = vi.fn();
  let finish: () => void = () => {};
  const confirm = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  let clean = () => {};
  const settle = async () => {
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 25)));
  };
  function buttons() {
    return Array.from(host.querySelectorAll<HTMLButtonElement>("dialog button"));
  }
  const find = (name: string) => buttons().find((b) => b.textContent?.trim() === name)!;
  try {
    trigger.focus();
    await act(async () => {
      clean = popup.confirm("تأكيد العملية", { onOk: confirm, onCancel: completed });
    });
    const dialog = host.querySelector("dialog")!;
    expect(dialog.classList.contains("mishop-store-popup")).toBe(true);
    expect(dialog.getAttribute("aria-label")).toBe("تنبيه");
    expect(
      buttons()
        .map((b) => b.textContent?.trim())
        .filter(Boolean),
    ).toEqual(["إلغاء", "تأكيد"]);
    await act(async () => find("تأكيد").click());
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(find("إلغاء").disabled).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('button[aria-label="إغلاق"]')?.disabled).toBe(
      true,
    );
    await act(async () => {
      find("تأكيد").click();
      find("إلغاء").click();
      dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(completed).not.toHaveBeenCalled();
    await act(async () => finish());
    await settle();
    expect(completed).toHaveBeenCalledTimes(1);
    expect(host.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      clean = popup.confirm("إلغاء العملية", { onOk: rejected });
    });
    await act(async () => find("إلغاء").click());
    await settle();
    expect(rejected).not.toHaveBeenCalled();
    expect(host.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => clean());
    store.remove();
    host.remove();
    document.documentElement.lang = "zh-CN";
    document.documentElement.dir = "ltr";
    proto.showModal = originalShow;
    proto.close = originalClose;
    vi.unstubAllGlobals();
  }
});
