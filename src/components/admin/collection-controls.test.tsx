// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { AdminCollectionAction } from "./collection-controls";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks }));
vi.mock("next-intl", async (original) => ({
  ...(await original<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));

it("opens static product create and import via canonical document links while other routes retain client navigation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <>
          <AdminCollectionAction kind="create" href="/admin/products/new" documentNavigation />
          <AdminCollectionAction kind="import" href="/admin/products/import" documentNavigation>
            导入商品
          </AdminCollectionAction>
          <AdminCollectionAction kind="create" href="/admin/other/new" />
        </>,
      ),
    );
    const links = [...host.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/admin/products/new",
      "/admin/products/import",
      "/admin/other/new",
    ]);
    const prevented: boolean[] = [];
    const cancelNavigation = (event: MouseEvent) => {
      prevented.push(event.defaultPrevented);
      event.preventDefault();
    };
    document.addEventListener("click", cancelNavigation);
    try {
      for (const link of links) await act(async () => link.click());
    } finally {
      document.removeEventListener("click", cancelNavigation);
    }
    expect(prevented).toEqual([false, false, true]);
    expect(mocks.push.mock.calls).toEqual([["/admin/other/new"]]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
