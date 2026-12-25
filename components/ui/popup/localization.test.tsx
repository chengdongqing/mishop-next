// @vitest-environment jsdom
import { act } from "react";
import { expect, it, vi } from "vite-plus/test";
import popup from ".";
it("uses the canonical page locale and RTL direction for imperative dialogs without a separate provider", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.documentElement.lang = "ar";
  document.documentElement.dir = "rtl";
  const host = document.createElement("div");
  host.id = "popup";
  document.body.append(host);
  const proto = HTMLDialogElement.prototype;
  const previousShow = proto.showModal,
    previousClose = proto.close;
  proto.showModal = function () {
    this.setAttribute("open", "");
  };
  proto.close = function () {
    this.removeAttribute("open");
  };
  let close = () => {};
  try {
    await act(async () => {
      close = popup.confirm("بيانات الاختبار", {});
    });
    const dialog = host.querySelector("dialog")!;
    expect(dialog.getAttribute("aria-label")).toBe("تنبيه");
    expect(dialog.querySelector('[dir="rtl"]')).not.toBeNull();
    const buttons = Array.from(dialog.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent?.trim())).toContain("تأكيد");
    expect(buttons.map((b) => b.textContent?.trim())).toContain("إلغاء");
    expect(buttons.some((b) => b.getAttribute("aria-label") === "إغلاق")).toBe(true);
  } finally {
    await act(async () => close());
    host.remove();
    document.documentElement.lang = "zh-CN";
    document.documentElement.dir = "ltr";
    proto.showModal = previousShow;
    proto.close = previousClose;
    vi.unstubAllGlobals();
  }
});
