// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Input from "./input";
import NumberInput from "./number-input";

vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));

function Quantity() {
  const [value, setValue] = useState(1);
  return <NumberInput min={1} max={2} value={value} onChange={setValue} storefrontStyle />;
}

it("password toggle stays a non-submit action and preserves form field value", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <form>
          <Input
            error
            name="password"
            placeholder="Password"
            type="password"
            defaultValue="secret"
          />
        </form>,
      ),
    );
    const input = host.querySelector("input")!;
    const toggle = host.querySelector("button")!;
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.type).toBe("password");
    expect(toggle.type).toBe("button");
    await act(async () => toggle.click());
    expect(input.type).toBe("text");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(new FormData(host.querySelector("form")!).get("password")).toBe("secret");
    await act(async () => toggle.click());
    expect(input.type).toBe("password");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("quantity controls respect bounds and retain actual cart values", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Quantity />));
    const [down, up] = host.querySelectorAll("button");
    const input = host.querySelector("input")!;
    expect(down.disabled).toBe(true);
    expect(up.disabled).toBe(false);
    await act(async () => up.click());
    expect(input.value).toBe("2");
    expect(up.disabled).toBe(true);
    await act(async () => down.click());
    expect(input.value).toBe("1");
    expect(down.disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
