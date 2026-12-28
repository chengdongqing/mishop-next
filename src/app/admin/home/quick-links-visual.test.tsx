// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import type { readHomeContent } from "@/modules/admin/content";
import QuickLinksVisual from "./quick-links-visual";

vi.mock("./actions", () => ({ updateContent: vi.fn() }));
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));

it("仅预览已上架的前六个快捷入口，四项为两列，且可独立选中后编辑", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const data = {
    quickLinks: Array.from({ length: 7 }, (_, i) => ({
      id: i + 1,
      title: `入口${i + 1}`,
      icon: "/icon.png",
      href: `/search?q=${i + 1}`,
      target: "_self",
      enabled: i < 4,
    })),
  } as unknown as Awaited<ReturnType<typeof readHomeContent>>;
  try {
    await act(async () => root.render(<QuickLinksVisual data={data} destinations={[]} />));
    const panel = host.querySelector<HTMLElement>("[data-admin-quick-link-preview]")!;
    expect(panel.dataset.columns).toBe("2");
    expect(panel.querySelectorAll("[data-quick-links-cell]")).toHaveLength(4);
    const choices = panel.querySelectorAll<HTMLButtonElement>("[data-quick-links-content]");
    await act(async () => choices[2].click());
    expect(choices[2].getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[data-admin-quick-link="3"]')?.textContent).toContain("/search?q=3");
    await act(async () =>
      root.render(
        <QuickLinksVisual
          data={{ ...data, quickLinks: data.quickLinks.map((row) => ({ ...row, enabled: true })) }}
          destinations={[]}
        />,
      ),
    );
    expect(panel.dataset.columns).toBe("3");
    expect(panel.querySelectorAll("[data-quick-links-cell]")).toHaveLength(6);
    expect(host.querySelector('[data-admin-quick-link="7"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
