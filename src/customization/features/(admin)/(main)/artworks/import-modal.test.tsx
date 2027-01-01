// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { App } from "antd";
import { it, expect, vi } from "vite-plus/test";
const mocks = vi.hoisted(() => ({
  zip: vi.fn(async (_file: File) => "imported"),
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

it("imports a selected built-in template through the same ZIP importer and recovers from errors", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  mocks.zip.mockClear();
  mocks.enqueue.mockClear();
  const bytes = Uint8Array.of(80, 75, 3, 4, 42);
  const fetchTemplate = vi.fn(async (_url: string) => ({
    ok: true,
    blob: async () => new Blob([bytes]),
  }));
  vi.stubGlobal("fetch", fetchTemplate);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const imported = vi.fn(),
    closed = vi.fn();
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
  const ok = () => dialog().querySelector<HTMLButtonElement>('button[aria-label="确定"]')!;
  const choose = (name: string) =>
    [...dialog().querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((button) =>
      button.textContent?.includes(name),
    )!;
  try {
    await act(async () =>
      root.render(
        <App>
          <ImportModal open onCancel={closed} onImported={imported} />
        </App>,
      ),
    );
    const tab = [...dialog().querySelectorAll("label")].find(
      (label) => label.textContent === "设计模板",
    );
    expect(tab).toBeTruthy();
    await act(async () => tab!.querySelector("input")!.click());
    expect(ok().disabled).toBe(true);
    expect(dialog().querySelectorAll("button[aria-pressed]")).toHaveLength(4);
    expect(dialog().querySelectorAll('img[src^="/pod-templates/"]')).toHaveLength(4);
    expect(dialog().querySelector('input[type="file"]')).toBeNull();
    expect(dialog().querySelector('input[type="url"]')).toBeNull();
    expect(fetchTemplate).not.toHaveBeenCalled();

    await act(async () => choose("霓虹灯招牌").click());
    expect(choose("霓虹灯招牌").getAttribute("aria-pressed")).toBe("true");
    expect(ok().disabled).toBe(false);
    expect(fetchTemplate).not.toHaveBeenCalled();
    fetchTemplate.mockResolvedValueOnce({ ok: false, blob: async () => new Blob() });
    await act(async () => ok().click());
    expect(fetchTemplate).toHaveBeenCalledWith(
      "/api/admin/customization/design-archive?template=neon-sign",
    );
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain("无法读取设计模板");
    expect(ok().disabled).toBe(false);
    expect(mocks.zip).not.toHaveBeenCalled();

    await act(async () => choose("钱包刻字").click());
    expect(choose("霓虹灯招牌").getAttribute("aria-pressed")).toBe("false");
    expect(dialog().querySelector('[role="alert"]')).toBeNull();
    let resolveImport!: (status: string) => void;
    mocks.zip.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveImport = resolve;
        }),
    );
    await act(async () => ok().click());
    expect(fetchTemplate).toHaveBeenLastCalledWith(
      "/api/admin/customization/design-archive?template=wallet-craft",
    );
    expect(ok().disabled).toBe(true);
    expect(choose("钱包刻字").disabled).toBe(true);
    const file = mocks.zip.mock.calls[0][0];
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe("wallet-craft.zip");
    expect(file.type).toBe("application/zip");
    expect(file.size).toBe(bytes.length);
    expect(mocks.enqueue).not.toHaveBeenCalled();
    await act(async () => resolveImport("skipped"));
    expect(imported).toHaveBeenCalledOnce();
    expect(closed).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
