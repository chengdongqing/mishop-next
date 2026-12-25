// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import AdminModal from "./admin-modal";

vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("Arabic AntD confirmation retains focus-direction and prevents duplicate confirmation/cancel while pending", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const close = vi.fn();
  let finish = () => {};
  const confirm = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  try {
    await act(async () =>
      root.render(
        <AdminModal
          open
          title="تأكيد"
          onOk={confirm}
          onCancel={close}
          closeOnOk
          maskClosable={false}
        >
          بيانات اختبار
        </AdminModal>,
      ),
    );
    const dialog = document.querySelector('[role="dialog"]')!;
    const primary = dialog.querySelector<HTMLButtonElement>(".ant-btn-primary")!;
    const cancel = dialog.querySelector<HTMLButtonElement>(".ant-btn-default")!;
    expect(document.querySelector(".ant-modal-wrap-rtl")).not.toBeNull();
    expect(primary.textContent).toBe("تأكيد");
    expect(cancel.textContent).toBe("إلغاء");
    await act(async () => primary.click());
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(cancel.disabled).toBe(true);
    await act(async () => {
      primary.click();
      cancel.click();
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
