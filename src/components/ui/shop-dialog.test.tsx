// @vitest-environment jsdom
import { act } from "react";
import { expect, it, vi } from "vite-plus/test";
import shopDialog from "./shop-dialog";
import { createShopT } from "@/i18n/shop/messages";

it("uses AntD RTL controls, prevents repeated pending approvals and restores focus", async () => {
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
  const store = document.body.appendChild(document.createElement("div"));
  store.className = "storefront";
  const trigger = store.appendChild(document.createElement("button"));
  const t = createShopT("ar");
  const wait = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 50)));
  const modal = () => store.querySelector<HTMLElement>('[role="dialog"]')!;
  const find = (label: string) =>
    modal().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const escape = () =>
    store.querySelector(".ant-modal-wrap")!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        keyCode: 27,
        bubbles: true,
        cancelable: true,
      }),
    );
  const canceled = vi.fn();
  let finish = () => {};
  const approved = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  let close = () => {};
  try {
    trigger.focus();
    await act(async () => {
      close = shopDialog.confirm("تأكيد العملية", { onOk: approved, onCancel: canceled });
    });
    expect(modal()).toBeTruthy();
    expect(store.querySelector(".ant-modal-wrap-rtl")).toBeTruthy();
    expect(modal().textContent).toContain("تأكيد العملية");
    expect(find(t("shopHome.close"))).toBeTruthy();
    expect(find(t("shopHome.confirm")).classList.contains("ant-btn-primary")).toBe(true);
    await act(async () => find(t("shopHome.confirm")).click());
    expect(approved).toHaveBeenCalledTimes(1);
    expect(find(t("shopHome.cancel")).disabled).toBe(true);
    expect(find(t("shopHome.close")).disabled).toBe(true);
    await act(async () => {
      find(t("shopHome.confirm")).click();
      find(t("shopHome.cancel")).click();
      escape();
    });
    expect(approved).toHaveBeenCalledTimes(1);
    expect(canceled).not.toHaveBeenCalled();
    await act(async () => finish());
    await wait();
    expect(canceled).toHaveBeenCalledTimes(1);
    expect(modal()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    const failed = vi.fn(async () => {
      throw new Error("private details");
    });
    await act(async () => {
      close = shopDialog.confirm("retry", { onOk: failed });
    });
    await act(async () => find(t("shopHome.confirm")).click());
    expect(modal().querySelector('[role="alert"]')?.textContent).toBe(
      t("shopHome.actionUnconfirmed"),
    );
    expect(modal().textContent).not.toContain("private details");
    expect(find(t("shopHome.cancel")).disabled).toBe(false);
    await act(async () => {
      document.documentElement.classList.add("dark");
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    });
    await wait();
    expect(store.querySelector(".ant-modal-wrap-rtl")).toBeNull();
    expect(find(createShopT("en")("shopHome.confirm"))).toBeTruthy();
    await act(async () => escape());
    await wait();
    expect(modal()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => close());
    await wait();
    store.remove();
    document.documentElement.lang = "zh-CN";
    document.documentElement.dir = "ltr";
    document.documentElement.classList.remove("dark");
    vi.unstubAllGlobals();
  }
});

it("keeps account dialogs within their shared appearance scope", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const account = document.body.appendChild(document.createElement("div"));
  account.dataset.accountLayout = "";
  let close = () => {};
  try {
    await act(async () => {
      close = shopDialog.alert("Account appearance");
    });
    expect(account.querySelector(".ant-modal-container")?.textContent).toContain(
      "Account appearance",
    );
    await act(async () => close());
  } finally {
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    account.remove();
    vi.unstubAllGlobals();
  }
});
