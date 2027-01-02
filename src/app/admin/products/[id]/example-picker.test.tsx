// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ExamplePicker from "./example-picker";
vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => (key: string) => key }));
vi.mock("@/modules/admin/dynamic-page/preview", () => ({
  buildDynamicPreview: vi.fn(async () => ({ js: "", css: "", html: "" })),
  dynamicPreviewDocument: () => "<div/>",
}));
vi.mock("./dynamic-preview-viewport", () => ({ default: () => null }));
vi.mock("antd", () => ({
  Modal: ({
    children,
    onOk,
    okText,
  }: {
    children: ReactNode;
    onOk: () => void;
    okText: string;
  }) => (
    <div>
      {children}
      <button data-import="" onClick={onOk}>
        {okText}
      </button>
    </div>
  ),
  Spin: () => null,
  Alert: () => null,
}));
it("lets admins import each reusable effect into the dynamic page source", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onImport = vi.fn();
  const assets = {
    compiler: "",
    runtime: "",
    theme: "",
    samples: {
      watch: "watch",
      speaker: "speaker",
      fragrance: "fragrance",
      material: "material source",
      wrap: "wrap source",
      vehicle: "vehicle source",
    },
  };
  try {
    await act(async () =>
      root.render(<ExamplePicker assets={assets} onCancel={() => {}} onImport={onImport} />),
    );
    for (const [name, source] of [
      ["MATERIAL LAB", "material source"],
      ["SURFACE LAB", "wrap source"],
      ["DRIVE LAB", "vehicle source"],
    ]) {
      const option = [...host.querySelectorAll("button[aria-pressed]")].find((button) =>
        button.textContent?.includes(name),
      ) as HTMLButtonElement;
      expect(option).toBeTruthy();
      await act(async () => option.click());
      await act(async () => host.querySelector<HTMLButtonElement>("[data-import]")!.click());
      expect(onImport).toHaveBeenLastCalledWith(name, source);
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
