// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import AdminSelect from "./admin-select";

vi.mock("next-intl", () => ({ useLocale: () => "ar" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("uses a real accessible Arabic AntD combobox and preserves native FormData, required and reset", async () => {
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
  const submit = vi.fn();
  const options = [
    { value: "2", label: "فئة أ" },
    { value: "7", label: "فئة ب" },
  ];
  try {
    await act(async () =>
      root.render(
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <AdminSelect name="category" label="الفئة" required defaultValue="" options={options} />
          <button type="submit">حفظ</button>
          <button type="reset">إعادة ضبط</button>
        </form>,
      ),
    );
    const form = host.querySelector("form")!;
    const combobox = host.querySelector<HTMLInputElement>('[role="combobox"]')!;
    expect(combobox.getAttribute("aria-label")).toBe("الفئة");
    expect(combobox.getAttribute("aria-required")).toBe("true");
    expect(host.querySelector(".ant-select-rtl")).not.toBeNull();
    expect(new FormData(form).get("category")).toBe("");
    await act(async () => form.requestSubmit());
    expect(submit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(combobox);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("الفئة");
    await act(async () =>
      host
        .querySelector(".ant-select-selector")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    const option = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")].find(
      (item) => item.textContent === "فئة ب",
    )!;
    expect(option).toBeDefined();
    await act(async () => option.click());
    expect(new FormData(form).get("category")).toBe("7");
    expect(form.checkValidity()).toBe(true);
    await act(async () => form.requestSubmit());
    expect(submit).toHaveBeenCalledTimes(1);
    await act(async () => form.reset());
    expect(new FormData(form).get("category")).toBe("");
    expect(form.checkValidity()).toBe(false);
    await act(async () =>
      root.render(
        <form>
          <AdminSelect
            name="category"
            label="الفئة"
            required
            disabled
            value="7"
            options={options}
          />
        </form>,
      ),
    );
    expect(new FormData(host.querySelector("form")!).has("category")).toBe(false);
    expect(host.querySelector("form")!.checkValidity()).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
