// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Dropdown from ".";
import Select from "../select";

it("键盘可打开下拉、跳过禁用项、移动选择并退出恢复焦点", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChange = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Dropdown
          label="语言"
          menus={[
            { key: "a", label: "简体" },
            { key: "b", label: "禁用", disabled: true },
            { key: "c", label: "English" },
          ]}
          onChange={onChange}
        >
          语言
        </Dropdown>,
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    const key = (el: Element, value: string) =>
      act(() =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }),
        ),
      );
    act(() => trigger.focus());
    await key(trigger, "ArrowDown");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.textContent).toBe("简体");
    await key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("English");
    await key(document.activeElement!, "Escape");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    await key(trigger, "ArrowUp");
    expect(document.activeElement?.textContent).toBe("English");
    act(() => (document.activeElement as HTMLButtonElement).click());
    expect(onChange).toHaveBeenCalledWith("c");
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("找回密码选择框使用原生可访问控件和真实name值", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChange = vi.fn();
  try {
    await act(async () =>
      root.render(
        <form>
          <Select
            label="选择找回方式"
            name="type"
            value="phone"
            required
            options={[
              { key: "phone", label: "手机号" },
              { key: "email", label: "邮箱" },
            ]}
            onChange={onChange}
          />
        </form>,
      ),
    );
    const select = host.querySelector<HTMLSelectElement>("select")!;
    expect(select.getAttribute("aria-label")).toBe("选择找回方式");
    expect(new FormData(host.querySelector("form")!).get("type")).toBe("phone");
    act(() => {
      select.value = "email";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("email");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
