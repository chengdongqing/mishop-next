// @vitest-environment jsdom
import { act } from "react";
import { expect, it, vi } from "vite-plus/test";
import { openShopFormModal } from "./shop-form-modal";
import { createShopT } from "@/i18n/shop/messages";

it("storefront AntD form modal localizes Arabic controls, blocks pending cancellation and restores trigger focus without submit", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  document.documentElement.lang = "ar";
  document.documentElement.dir = "rtl";
  const shop = document.body.appendChild(document.createElement("div"));
  shop.className = "storefront";
  const trigger = shop.appendChild(document.createElement("button"));
  trigger.textContent = "إضافة عنوان جديد";
  const t = createShopT("ar");
  const submit = vi.fn();
  let setBusy: (busy: boolean) => void = () => {};
  const wait = async () => {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 1200));
    });
  };
  const modal = () => shop.querySelector<HTMLElement>(".ant-modal-wrap")!;
  const dismiss = () =>
    modal().dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        bubbles: true,
        cancelable: true,
      }),
    );
  const options: Parameters<typeof openShopFormModal>[0] = {
    title: t("shopHome.addShippingAddress"),
    closeLabel: t("shopHome.close"),
    content(close, updateBusy) {
      setBusy = updateBusy;
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label htmlFor="address-name">{t("shopHome.name")}</label>
          <input id="address-name" />
          <button type="button" onClick={close}>
            {t("shopHome.cancel")}
          </button>
          <button type="submit">{t("shopHome.confirm")}</button>
        </form>
      );
    },
  };
  try {
    trigger.focus();
    await act(async () => openShopFormModal(options));
    expect(modal()).toBeTruthy();
    expect(modal().className).toContain("ant-modal-wrap-rtl");
    expect(shop.querySelector(".ant-modal-title")?.textContent).toContain("إضافة عنوان شحن");
    expect(shop.querySelector("label[for=address-name]")?.textContent).toBe("الاسم");
    expect(shop.querySelector('button[aria-label="إغلاق"]')).not.toBeNull();
    expect(
      Array.from(modal().querySelectorAll("button")).some((b) => b.textContent === "إلغاء"),
    ).toBe(true);
    await act(async () => setBusy(true));
    expect(shop.querySelector<HTMLButtonElement>('button[aria-label="إغلاق"]')?.disabled).toBe(true);
    await act(async () => dismiss());
    expect(modal()).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
    await act(async () => setBusy(false));
    await act(async () => dismiss());
    await wait();
    expect(shop.querySelector(".ant-modal-wrap")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(submit).not.toHaveBeenCalled();
    await act(async () => openShopFormModal(options));
    const cancel = Array.from(modal().querySelectorAll("button")).find(
      (button) => button.textContent === t("shopHome.cancel"),
    )!;
    await act(async () => cancel.click());
    await wait();
    expect(shop.querySelector(".ant-modal-wrap")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(submit).not.toHaveBeenCalled();
  } finally {
    const close = shop.querySelector<HTMLButtonElement>('button[aria-label="إغلاق"]');
    if (close) {
      await act(async () => {
        setBusy(false);
      });
      await act(async () => close.click());
      await wait();
    }
    shop.remove();
    document.documentElement.lang = "zh-CN";
    document.documentElement.dir = "ltr";
    vi.unstubAllGlobals();
  }
});
