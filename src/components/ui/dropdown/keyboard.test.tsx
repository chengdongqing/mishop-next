// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Dropdown from ".";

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
