// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import MediaUpload from "./media-upload";
import { createAdminT } from "@/i18n/admin/messages";

vi.mock("@/i18n/admin/client", () => ({ useAdminT: () => createAdminT("en") }));
vi.mock("./antd-provider", () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("antd", () => ({
  Button: ({ children }: { children: ReactNode }) => <button>{children}</button>,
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

it("puts the default image format/size in the hover+focus hint without a visible paragraph; leaves video instructions alone", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const uploaded = vi.fn();
  const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ url: "/fixture.png" }) }));
  vi.stubGlobal("fetch", fetchMock);
  try {
    await act(async () => root.render(<MediaUpload scope="product" onUploaded={uploaded} />));
    const hint = host.querySelector<HTMLElement>("[data-tooltip]")!;
    expect(hint.dataset.tooltip).toBe("JPG, PNG, WebP or GIF · max 8 MB");
    expect(hint.dataset.trigger).toBe("hover,focus");
    expect(host.querySelector("p")).toBeNull();
    expect(host.querySelector("span.sr-only")?.textContent).toBe(hint.dataset.tooltip);
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(input.accept).toBe("image/jpeg,image/png,image/webp,image/gif");
    Object.defineProperty(input, "files", {
      value: [new File(["pixels"], "fixture.png", { type: "image/png" })],
      configurable: true,
    });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(uploaded).toHaveBeenCalledWith("/fixture.png");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => root.render(<MediaUpload scope="content" kind="video" />));
    expect(host.querySelector("[data-tooltip]")).toBeNull();
    expect(host.querySelector("p")?.textContent).toContain("MP4 / WebM");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
