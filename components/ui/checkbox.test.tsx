// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Checkbox from "./checkbox";

it("协议框初始未选，主动勾选后重试保留真实字段；主动取消仍不允许提交", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <form>
          <Checkbox name="agreed" value="1" required preserveSelectionOnReset>
            同意协议
          </Checkbox>
        </form>,
      ),
    );
    const form = host.querySelector("form")!,
      input = host.querySelector("input")!;
    expect(input.checked).toBe(false);
    expect(form.checkValidity()).toBe(false);
    await act(async () => input.click());
    expect(input.checked).toBe(true);
    expect(new FormData(form).get("agreed")).toBe("1");
    await act(async () => form.reset());
    expect(input.checked).toBe(true);
    expect(form.checkValidity()).toBe(true);
    expect(new FormData(form).get("agreed")).toBe("1");
    await act(async () => input.click());
    await act(async () => form.reset());
    expect(input.checked).toBe(false);
    expect(form.checkValidity()).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("普通非受控复选框遵守原生表单重置", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <form>
          <Checkbox name="x" value="1">
            选项
          </Checkbox>
        </form>,
      ),
    );
    const form = host.querySelector("form")!,
      input = host.querySelector("input")!;
    await act(async () => input.click());
    expect(input.checked).toBe(true);
    await act(async () => form.reset());
    expect(input.checked).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
