// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import CloseIcon from "./close-icon";
import Rate from "./rate";

vi.mock("@/i18n/shop/client", () => ({
  useShopT: () => (_key: string, args: { n: number }) => `Star ${args.n}`,
}));

it("close control preserves size and non-submission; rating selects and disables correctly", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const close = vi.fn();
  const change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <form>
          <CloseIcon size={24} hoverable={false} onClick={close} />
          <Rate name="stars" defaultValue={3} onChange={change} />
        </form>,
      ),
    );
    const closer = host.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!;
    expect(closer.type).toBe("button");
    expect(closer.style.width).toBe("24px");
    await act(async () => closer.click());
    expect(close).toHaveBeenCalledTimes(1);
    const star = host.querySelector<HTMLButtonElement>('button[aria-label="Star 4"]')!;
    await act(async () => star.click());
    expect(change).toHaveBeenCalledWith(4);
    expect(star.getAttribute("aria-pressed")).toBe("true");
    expect(new FormData(host.querySelector("form")!).get("stars")).toBe("4");
    await act(async () => root.render(<Rate disabled onChange={change} />));
    expect([...host.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
    await act(async () => host.querySelector("button")!.click());
    expect(change).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
