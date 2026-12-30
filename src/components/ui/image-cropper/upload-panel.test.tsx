// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import UploadPanel from "./upload-panel";
const warning = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast", () => ({ default: { warning } }));
vi.mock("antd", () => ({
  Tooltip: ({
    children,
    title,
    trigger,
  }: {
    children: ReactNode;
    title: string;
    trigger: string[];
  }) => (
    <div data-tooltip={title} data-trigger={trigger.join(",")}>
      {children}
    </div>
  ),
}));
it("moves avatar guidance into hover/focus while preserving input and rejection messages", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host),
    choose = vi.fn();
  try {
    await act(async () => root.render(<UploadPanel onChange={choose} t={createShopT("en")} />));
    const hint = host.querySelector<HTMLElement>("[data-tooltip]")!;
    expect(hint.dataset.tooltip).toBe("JPG, PNG, JPEG or WebP, up to 5 MB");
    expect(hint.dataset.trigger).toBe("hover,focus");
    expect(host.querySelector("p")).toBeNull();
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(input.getAttribute("aria-label")).toBe("Upload avatar");
    const invalid = new File(["x"], "bad.txt", { type: "text/plain" });
    Object.defineProperty(input, "files", { value: [invalid], configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(warning).toHaveBeenCalledOnce();
    expect(choose).not.toHaveBeenCalled();
    const valid = new File(["x"], "ok.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [valid], configurable: true });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(choose).toHaveBeenCalledWith(valid);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
