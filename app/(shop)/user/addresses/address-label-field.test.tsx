// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import { supportedLocales } from "@/i18n/locales";
import AddressLabelField from "./address-label-field";

it("presets set only the existing label field, never auto-select or submit; custom label remains editable", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host),
    submit = vi.fn((e: React.FormEvent) => e.preventDefault());
  try {
    await act(async () =>
      root.render(
        <form onSubmit={submit}>
          <AddressLabelField t={createShopT("zh-CN")} />
        </form>,
      ),
    );
    const form = host.querySelector("form")!,
      label = host.querySelector<HTMLInputElement>('input[name="label"]')!;
    const buttons = [...host.querySelectorAll("button")];
    expect(new FormData(form).get("label")).toBe("");
    expect(
      buttons.every((b) => b.getAttribute("aria-pressed") === "false" && b.type === "button"),
    ).toBe(true);
    await act(async () => buttons[1].click());
    expect(new FormData(form).get("label")).toBe("公司");
    expect(buttons[1].getAttribute("aria-pressed")).toBe("true");
    expect(submit).not.toHaveBeenCalled();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        label,
        "办公室",
      );
      label.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(new FormData(form).get("label")).toBe("办公室");
    expect(buttons.every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
    await act(async () =>
      root.render(
        <form>
          <AddressLabelField key="edit" t={createShopT("zh-CN")} initialLabel="旧地址" />
        </form>,
      ),
    );
    expect(new FormData(host.querySelector("form")!).get("label")).toBe("旧地址");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("all storefront locales provide three nonempty, distinct labels within the existing 10-character limit", () => {
  const expected = [
    ["家", "公司", "学校"],
    ["家", "公司", "學校"],
    ["Home", "Company", "School"],
    ["المنزل", "الشركة", "المدرسة"],
  ];
  supportedLocales.forEach((locale, i) => {
    const t = createShopT(locale);
    const labels = [
      t("shopHome.addressTagHome"),
      t("shopHome.addressTagCompany"),
      t("shopHome.addressTagSchool"),
    ];
    expect(labels).toEqual(expected[i]);
    expect(new Set(labels).size).toBe(3);
    expect(labels.every((s) => s.length > 0 && s.length <= 10)).toBe(true);
  });
});
