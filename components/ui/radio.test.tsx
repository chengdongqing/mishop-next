// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Radio from "./radio";
function Example() {
  const [gender, setGender] = useState("female");
  return (
    <form>
      <Radio
        name="gender"
        value="male"
        checked={gender === "male"}
        onClick={() => setGender("male")}
      >
        男
      </Radio>
      <Radio
        name="gender"
        value="female"
        checked={gender === "female"}
        onClick={() => setGender("female")}
      >
        女
      </Radio>
    </form>
  );
}
it("单选控件的语义、选中视觉与表单真实值一致", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Example />));
    const radios = host.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[1].checked).toBe(true);
    expect(new FormData(host.querySelector("form")!).get("gender")).toBe("female");
    await act(async () => radios[0].click());
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(false);
    expect(new FormData(host.querySelector("form")!).get("gender")).toBe("male");
    expect(host.querySelector('label[role="button"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("非受控单选的默认值、原生分组、禁用和表单重置保持一致", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <form>
          <Radio name="mode" value="custom" defaultChecked>
            自定义
          </Radio>
          <Radio name="mode" value="role">
            角色
          </Radio>
          <Radio name="mode" value="disabled" disabled>
            禁用
          </Radio>
        </form>,
      ),
    );
    const form = host.querySelector("form")!;
    const inputs = host.querySelectorAll("input");
    expect(new FormData(form).get("mode")).toBe("custom");
    await act(async () => inputs[1].click());
    expect(inputs[0].checked).toBe(false);
    expect(new FormData(form).get("mode")).toBe("role");
    await act(async () => inputs[2].click());
    expect(new FormData(form).get("mode")).toBe("role");
    await act(async () => form.reset());
    expect(new FormData(form).get("mode")).toBe("custom");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
