// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import CityPicker from ".";

it("城市三级选择由真实按钮操作，退出保留已提交地区并恢复焦点", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChange = vi.fn();
  try {
    await act(async () =>
      root.render(
        <form>
          <CityPicker
            name="city"
            placeholder="城市"
            required
            aria-describedby="city-error"
            onChange={onChange}
          />
          <p id="city-error">请选择城市</p>
        </form>,
      ),
    );
    const trigger = host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
    expect(trigger.getAttribute("aria-describedby")).toBe("city-error");
    const choose = async (name: string) => {
      const item = Array.from(host.querySelectorAll<HTMLButtonElement>("[data-city-choice]")).find(
        (b) => b.textContent === name,
      )!;
      await act(async () => item.click());
    };
    await act(async () => trigger.click());
    expect(document.activeElement?.textContent).toBe("北京");
    await choose("北京");
    await choose("北京市");
    await choose("东城区");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    const data = new FormData(host.querySelector("form")!);
    expect(JSON.parse(data.get("city") as string).map((c: { name: string }) => c.name)).toEqual([
      "北京",
      "北京市",
      "东城区",
    ]);
    expect(onChange).toHaveBeenCalledTimes(1);
    await act(async () => trigger.click());
    expect(host.querySelector('[data-city-choice][aria-pressed="true"]')?.textContent).toBe(
      "东城区",
    );
    await act(async () =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(document.activeElement).toBe(trigger);
    expect(new FormData(host.querySelector("form")!).get("city")).toBe(data.get("city"));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
