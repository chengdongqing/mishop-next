// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "antd";
import { it, expect, vi } from "vite-plus/test";
const mocks = vi.hoisted(() => ({
  zip: vi.fn(async () => "imported"),
  enqueue: vi.fn(async () => ({ status: "queued" })),
}));
vi.mock("@pod/services/artwork", () => ({ importArtworkZip: mocks.zip }));
vi.mock("@pod/features/standalone/imports/teeinblue-jobs", () => ({
  useTeeinblueJobs: (selector: (x: unknown) => unknown) => selector({ enqueue: mocks.enqueue }),
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
import ImportModal from "./import-modal";
it("shows only the chosen ZIP or Teeinblue input and submits the correct source", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const imported = vi.fn(),
    closed = vi.fn();
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
  const ok = () => dialog().querySelector<HTMLButtonElement>('button[aria-label="确定"]')!;
  const switchTo = async (label: string) => {
    const el = [...dialog().querySelectorAll("label")].find((x) => x.textContent === label);
    expect(el).toBeTruthy();
    await act(async () => el!.querySelector("input")!.click());
  };
  try {
    await act(async () =>
      root.render(
        <App>
          <ImportModal open onCancel={closed} onImported={imported} />
        </App>,
      ),
    );
    expect(dialog().querySelector('input[type="url"]')).not.toBeNull();
    expect(dialog().querySelector('input[type="file"]')).toBeNull();
    expect(ok().disabled).toBe(true);
    await switchTo("ZIP 文件");
    expect(dialog().querySelector('input[type="url"]')).toBeNull();
    const file = new File(["abc"], "sample.zip", { type: "application/zip" });
    const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
      Object.defineProperty(input, "files", { configurable: true, value: [file] });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(dialog().textContent).toContain("sample.zip");
    expect(ok().disabled).toBe(false);
    await switchTo("商品链接");
    expect(dialog().querySelector('input[type="file"]')).toBeNull();
    const url = dialog().querySelector<HTMLInputElement>('input[type="url"]')!;
    expect(url.placeholder).toBe("请输入 Teeinblue 商品链接");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        url,
        "https://example.invalid/product",
      );
      url.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(ok().disabled).toBe(false);
    await act(async () => ok().click());
    expect(mocks.enqueue).toHaveBeenCalledWith(
      { sourceUrl: "https://example.invalid/product" },
      expect.any(AbortSignal),
    );
    expect(mocks.zip).not.toHaveBeenCalled();
    await switchTo("ZIP 文件");
    expect(dialog().querySelector('input[type="url"]')).toBeNull();
    expect(dialog().textContent).toContain("sample.zip");
    await act(async () => ok().click());
    expect(mocks.zip).toHaveBeenCalledWith(file);
    expect(imported).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
