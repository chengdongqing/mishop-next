// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { BannerPreview } from "./banner-list";

vi.mock("./actions", () => ({ updateContent: vi.fn(), findBannerProducts: vi.fn() }));
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/components/admin/admin-image-preview", () => ({
  default: ({ urls, onClose }: { urls: string[]; onClose: () => void }) => (
    <div role="dialog">
      <span>{urls[0]}</span>
      <button onClick={onClose}>关闭</button>
    </div>
  ),
}));

it.each([{ large: true }, { tall: true }, {}])(
  "previews the original banner in each presentation",
  async (props) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const src = "/uploads/example-banner.png";
    try {
      await act(async () => root.render(<BannerPreview src={src} {...props} />));
      await act(async () =>
        host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click(),
      );
      expect(host.querySelector('[role="dialog"]')?.textContent).toContain(src);
      await act(async () =>
        host.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click(),
      );
      expect(host.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);
